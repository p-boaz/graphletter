import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "csv-parse/sync";
import { z } from "zod";

const field = z
  .string()
  .trim()
  .min(1)
  .regex(/^[^\p{Cc}]+$/u);
const grant = z.strictObject({ system: field, account: field, privilege: field });
const snapshot = grant.extend({ as_of: z.iso.date() });
const decision = grant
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

// Match individual privileges. An account can keep one grant and lose another.
export function reviewAccess(files: { grants: string; decisions: string; retest?: string }) {
  const grants = readRows("grants.csv", files.grants, snapshot);
  const decisions = readRows("decisions.csv", files.decisions, decision);
  const retest = files.retest === undefined ? null : readRows("retest.csv", files.retest, snapshot);
  const [first] = grants.values();
  const retestedOn = retest?.values().next().value?.as_of ?? null;

  for (const row of [...grants.values(), ...decisions.values(), ...(retest?.values() ?? [])]) {
    if (row.system !== first.system) throw new Error("All records must name the same system");
  }
  for (const row of grants.values()) {
    if (row.as_of !== first.as_of) throw new Error("grants.csv: mixed snapshot dates");
  }
  for (const row of retest?.values() ?? []) {
    if (row.as_of !== retestedOn) throw new Error("retest.csv: mixed snapshot dates");
  }
  for (const [id, row] of decisions) {
    if (!grants.has(id)) throw new Error("Decision for a privilege outside the original export");
    if (row.reviewed_on < first.as_of) throw new Error("Decision predates the original export");
    if (retestedOn && retestedOn <= row.reviewed_on) {
      throw new Error("Retest must be dated after all decisions");
    }
  }

  const allGrants = new Map([...grants, ...(retest ?? [])]);
  const results = Array.from(allGrants, ([id, { account, privilege }]) => {
    const review = decisions.get(id) ?? null;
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
