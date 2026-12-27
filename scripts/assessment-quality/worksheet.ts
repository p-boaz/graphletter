import { readFileSync } from "node:fs";
import { z } from "zod";
import { SCF_EDITION } from "../../lib/scf/catalog-stats";
import { digest, fingerprint, type Pair } from "./cases";

export const verdicts = ["pass", "partial", "fail", "not_applicable"] as const;
export interface Question {
  key: string;
  title: string;
  options: readonly string[];
}
export interface Sheet {
  id: string;
  title: string;
  description: string;
  source: string;
  content: string;
  questions: Question[];
}
export interface Packet {
  name: "labels" | "reviews";
  fingerprint: string;
  sheets: Sheet[];
}

export function labelPacket(pairs: Pair[]): Packet {
  return {
    name: "labels",
    fingerprint: fingerprint(pairs),
    sheets: pairs.map(({ id, control, objectives, maturity, source, content }) => ({
      id,
      title:
        id
          .split("/")[0]
          .replaceAll("-", " ")
          .replace(/^./, (c) => c.toUpperCase()) +
        " · " +
        control.id,
      description: control.title + "\n" + control.description,
      source,
      content,
      questions: [
        ...objectives.map((o) => ({
          key: o.id,
          title: o.scf_ao_id + "\n" + o.assessment_objective,
          options: verdicts,
        })),
        {
          key: "maturity",
          title:
            "Highest supported maturity level\n" +
            Object.entries(maturity)
              .filter(([, text]) => text)
              .map(([key, text]) => key.split("_")[1] + "  " + text)
              .join("\n\n"),
          options: Object.entries(maturity)
            .filter(([, text]) => text)
            .map(([key]) => key.split("_")[1]),
        },
      ],
    })),
  };
}

const responses = z.strictObject({
  fingerprint: z.string(),
  referenceMode: z.literal("ai-assisted").optional(),
  draftDigest: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  answers: z.record(z.string(), z.record(z.string(), z.string())),
});
export type Answers = z.infer<typeof responses>["answers"];

// Separate the two modes even if an older worksheet ignores extra fields on import.
const assistedFingerprint = (packet: Packet, draftDigest: string) =>
  digest("ai-assisted:" + packet.fingerprint + ":" + draftDigest);

export function readAnswers(packet: Packet, input: unknown): Answers {
  const { fingerprint, answers, referenceMode, draftDigest } = responses.parse(input);
  if (referenceMode && packet.name !== "labels") throw new Error("Unexpected reference mode");
  if (
    Boolean(referenceMode) !== Boolean(draftDigest) ||
    fingerprint !== (draftDigest ? assistedFingerprint(packet, draftDigest) : packet.fingerprint)
  )
    throw new Error("Answers belong to a different worksheet");
  if (Object.keys(answers).length !== packet.sheets.length) throw new Error("Incomplete case list");
  for (const sheet of packet.sheets) {
    const row = answers[sheet.id];
    if (!row) throw new Error("Missing answers for " + sheet.title);
    for (const q of sheet.questions) {
      if (!q.options.includes(row[q.key]))
        throw new Error(`Missing or invalid answer: ${sheet.title} / ${q.key}`);
    }
    if (
      Object.keys(row).some((key) => key !== "note" && !sheet.questions.some((q) => q.key === key))
    ) {
      throw new Error("Unexpected answer for " + sheet.title);
    }
  }
  return answers;
}

const suggestion = z.strictObject({
  value: z.string(),
  reason: z.string().trim().min(1),
  lines: z.array(z.number().int().positive()).min(1),
});
const drafts = z.strictObject({
  fingerprint: z.string(),
  suggestions: z.record(z.string(), z.record(z.string(), suggestion)),
});

function assistedPacket(packet: Packet, input: unknown) {
  const { fingerprint, suggestions } = drafts.parse(input);
  if (packet.name !== "labels" || fingerprint !== packet.fingerprint)
    throw new Error("Suggestions belong to a different worksheet");
  if (Object.keys(suggestions).length !== packet.sheets.length)
    throw new Error("Incomplete draft case list");
  for (const sheet of packet.sheets) {
    const row = suggestions[sheet.id];
    if (!row || Object.keys(row).length !== sheet.questions.length)
      throw new Error("Check suggestions for " + sheet.id);
    const lines = sheet.content.split("\n");
    for (const { key, options } of sheet.questions) {
      const draft = row[key];
      if (
        !draft ||
        !options.includes(draft.value) ||
        draft.lines.some((n) => !lines[n - 1]?.trim())
      )
        throw new Error(`Invalid suggestion or source line for ${sheet.id} / ${key}`);
    }
  }
  const draftDigest = digest(JSON.stringify(suggestions));
  return {
    ...packet,
    fingerprint: assistedFingerprint(packet, draftDigest),
    draftDigest,
    suggestions,
    referenceMode: "ai-assisted",
  };
}

// Data goes into an inert JSON element. Handbook text and model answers are
// untrusted and must never become HTML, URLs or executable JavaScript.
export function worksheet(packet: Packet, input?: unknown) {
  const template = readFileSync("scripts/assessment-quality/worksheet.html", "utf8");
  const review = input === undefined ? packet : assistedPacket(packet, input);
  const data = JSON.stringify({ ...review, edition: SCF_EDITION }).replaceAll("<", "\\u003c");
  return template.replace("<!--PACKET-->", () => data);
}
