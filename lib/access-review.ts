import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import { z } from "zod";

const field = z
  .string()
  .trim()
  .min(1)
  .regex(/^[^\p{Cc}]+$/u);
const grant = z.strictObject({ system: field, account: field, privilege: field });
const snapshot = grant.extend({ as_of: z.iso.date() });
const reviewed = grant
  .extend({
    reviewed_on: z.iso.date(),
    decision: z.enum(["keep", "remove"]),
    reviewer: field,
    reason: field,
    ticket: z.union([field, z.literal("")]),
  })
  .refine((row) => row.decision !== "remove" || row.ticket, {
    message: "A removal needs a ticket",
    path: ["ticket"],
  });
const pending = grant.extend({
  reviewed_on: z.literal(""),
  decision: z.literal(""),
  reviewer: z.literal(""),
  reason: z.literal(""),
  ticket: z.literal(""),
});
const decision = z.discriminatedUnion("decision", [reviewed, pending]);

type Grant = z.infer<typeof grant>;

function key(row: Grant) {
  return JSON.stringify([row.account, row.privilege]);
}

function readRows<T extends Grant>(name: string, input: string, schema: z.ZodType<T>) {
  const records: unknown[] = parse(input, {
    bom: true,
    trim: true,
    skip_empty_lines: true,
    columns(headers: string[]) {
      if (new Set(headers).size !== headers.length) throw new Error(name + ": duplicate columns");
      return headers;
    },
  });
  if (!records.length) throw new Error(name + ": expected a nonempty export");
  const rows = new Map<string, T>();
  for (const [index, record] of records.entries()) {
    const parsed = schema.safeParse(record);
    const position = name + ", record " + (index + 1);
    if (!parsed.success) {
      const error = parsed.error.issues[0];
      throw new Error(position + " (" + error.path.join(".") + "): " + error.message);
    }
    const id = key(parsed.data);
    if (rows.has(id)) throw new Error(position + ": duplicate account and privilege");
    rows.set(id, parsed.data);
  }
  return rows;
}

function originalGrants(input: string) {
  const grants = readRows("grants.csv", input, snapshot);
  const [first] = grants.values();
  for (const row of grants.values()) {
    if (row.system !== first.system) throw new Error("All records must name the same system");
    if (row.as_of !== first.as_of) throw new Error("grants.csv: mixed snapshot dates");
  }
  return { grants, first };
}

export function prepareDecisions(directory: string) {
  const { grants } = originalGrants(readFileSync(join(directory, "grants.csv"), "utf8"));
  const rows = Array.from(grants.values(), ({ system, account, privilege }) => {
    // Prefixing a formula with an apostrophe would change the identifier on the next read.
    if ([system, account, privilege].some((value) => /^[=+@-]/.test(value))) {
      throw new Error(
        "Use safe identifiers before creating a spreadsheet. A field starts with a formula character."
      );
    }
    return {
      system,
      reviewed_on: "",
      account,
      privilege,
      decision: "",
      reviewer: "",
      reason: "",
      ticket: "",
    };
  });
  writeFileSync(join(directory, "decisions.csv"), stringify(rows, { header: true }), {
    flag: "wx",
    mode: 0o600,
  });
  return rows.length;
}

// Match individual privileges. An account can keep one grant and lose another.
export function reviewAccess(files: { grants: string; decisions: string; retest?: string }) {
  const { grants, first } = originalGrants(files.grants);
  const decisions = readRows("decisions.csv", files.decisions, decision);
  const retest = files.retest === undefined ? null : readRows("retest.csv", files.retest, snapshot);
  const retestedOn = retest?.values().next().value?.as_of ?? null;

  for (const row of [...decisions.values(), ...(retest?.values() ?? [])]) {
    if (row.system !== first.system) throw new Error("All records must name the same system");
  }
  for (const row of retest?.values() ?? []) {
    if (row.as_of !== retestedOn) throw new Error("retest.csv: mixed snapshot dates");
  }
  if (retestedOn && retestedOn <= first.as_of)
    throw new Error("Retest must be dated after the original export");
  for (const [id, row] of decisions) {
    if (!grants.has(id)) throw new Error("Decision for a privilege outside the original export");
    if (!row.decision) continue;
    if (row.reviewed_on < first.as_of) throw new Error("Decision predates the original export");
    if (retestedOn && retestedOn <= row.reviewed_on) {
      throw new Error("Retest must be dated after all decisions");
    }
  }

  const allGrants = new Map([...grants, ...(retest ?? [])]);
  const results = Array.from(allGrants, ([id, { account, privilege }]) => {
    const entry = decisions.get(id);
    const review = entry?.decision ? entry : null;
    const present = retest?.has(id) ?? null;
    const status = classify(grants.has(id), review?.decision, present);
    const followUp = status !== "Approved" && status !== "Absent on retest";
    return { account, privilege, review, present, status, followUp };
  });
  return { system: first.system, asOf: first.as_of, retestedOn, results };
}

function classify(
  original: boolean,
  decision: "keep" | "remove" | undefined,
  present: boolean | null
) {
  if (!original) return "New grant";
  if (!decision) return "Missing decision";
  if (decision === "keep") return present === false ? "Unexpected absence" : "Approved";
  if (present === null) return "Retest needed";
  return present ? "Still granted" : "Absent on retest";
}

export type AccessReview = ReturnType<typeof reviewAccess>;

export function readAccessReview(directory: string) {
  const read = (name: string) => readFileSync(join(directory, name), "utf8");
  let retest: string | undefined;
  try {
    retest = read("retest.csv");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  return reviewAccess({ grants: read("grants.csv"), decisions: read("decisions.csv"), retest });
}
