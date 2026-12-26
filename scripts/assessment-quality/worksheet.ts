import { readFileSync } from "node:fs";
import { z } from "zod";
import { SCF_EDITION } from "../../lib/scf/catalog-stats";
import { fingerprint, type Pair } from "./cases";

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
  answers: z.record(z.string(), z.record(z.string(), z.string())),
});
export type Answers = z.infer<typeof responses>["answers"];

export function readAnswers(packet: Packet, input: unknown): Answers {
  const { fingerprint, answers } = responses.parse(input);
  if (fingerprint !== packet.fingerprint)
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

// Data goes into an inert JSON element. Handbook text and model answers are
// untrusted and must never become HTML, URLs or executable JavaScript.
export function worksheet(packet: Packet) {
  const template = readFileSync("scripts/assessment-quality/worksheet.html", "utf8");
  const data = JSON.stringify({ ...packet, edition: SCF_EDITION }).replaceAll("<", "\\u003c");
  return template.replace("<!--PACKET-->", () => data);
}
