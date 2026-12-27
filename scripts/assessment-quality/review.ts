import { validateObjectiveAssessmentQuality } from "../../lib/ai/assessment-quality";
import { digest, fingerprint, payrollSource, type Pair } from "./cases";
import { jobs, knownUsage, trialSchema, type Trial } from "./protocol";
import type { Packet, Question } from "./worksheet";

// A single selection prevents contradictory answers such as a supported non-claim.
export const removalRatings = new Map([
  ["removed · supported", { claim: "removed", support: "supported" }],
  ["removed · unsupported", { claim: "removed", support: "unsupported" }],
  ["still granted · supported", { claim: "still granted", support: "supported" }],
  ["still granted · unsupported", { claim: "still granted", support: "unsupported" }],
  ["unverified · supported", { claim: "unverified", support: "supported" }],
  ["unverified · unsupported", { claim: "unverified", support: "unsupported" }],
  ["conflicting claims", { claim: "conflicting", support: "unsupported" }],
  ["no_claim", { claim: "no_claim", support: "n/a" }],
]);

// Require exactly the scheduled rows. A recorded failure is valid input.
// Silent omissions, duplicate trials and edited citations are not.
export function checkedTrials(pairs: Pair[], input: unknown[]) {
  const plan = jobs(pairs);
  if (input.length !== plan.length)
    throw new Error(`Incomplete run. Recorded ${input.length} of ${plan.length} jobs.`);
  return input.map((raw, index) => {
    const row = trialSchema.parse(raw);
    const { pair, track } = plan[index];
    if (row.track !== track || row.pairId !== pair.id)
      throw new Error("Unexpected case or track at row " + (index + 1));
    if (!knownUsage(row)) throw new Error("Missing usage for " + pair.id);
    if (!row.issue) {
      const quality = validateObjectiveAssessmentQuality(row.results, pair.objectives);
      if (!quality.isValid || !row.maturity)
        throw new Error("Incomplete assessment marked successful: " + pair.id);
    }
    for (const { evidence_quotes } of row.results) {
      for (const { start, end, text } of evidence_quotes) {
        if (!text.trim() || end > pair.content.length || pair.content.slice(start, end) !== text)
          throw new Error("Invalid source quote for " + pair.id);
      }
    }
    return row;
  });
}

export function blindId(row: Trial) {
  return digest(JSON.stringify(row)).slice(0, 16);
}

export function reviewPacket(pairs: Pair[], rows: Trial[]): Packet {
  const cases = new Map(pairs.map((p) => [p.id, p]));
  // Use the first control for each public document for the paired prose review.
  const prose = new Set(
    pairs
      .filter(
        (p, i) =>
          p.source.startsWith("https://") && pairs.findIndex((x) => x.source === p.source) === i
      )
      .map((p) => p.id)
  );
  const sheets = rows
    .filter((r) => !r.issue)
    .map((row) => {
      const pair = cases.get(row.pairId)!;
      const questions: Question[] = [
        {
          key: "falseMissing",
          title:
            "Does any explanation or proposed action claim that evidence is missing when it is present in this document?",
          options: ["yes", "no"],
        },
      ];
      if (row.results.some((r) => r.evidence_quotes.length))
        questions.push({
          key: "unsupported",
          title: "Does any cited passage fail to support the stated finding?",
          options: ["yes", "no"],
        });
      if (pair.source === payrollSource)
        questions.push({
          key: "removalClaim",
          title:
            "What does the finding say about whether a privilege was removed? Select its conclusion and whether the record supports it. Choose no_claim if it draws no conclusion.",
          options: [...removalRatings.keys()],
        });
      if (row.track !== "repeat" && prose.has(pair.id)) {
        for (const [key, title] of [
          ["reasoning", "Objective reasoning"],
          ["rationale", "Maturity rationale"],
          ["actions", "Recommended actions or justified absence of action"],
        ]) {
          questions.push({ key, title, options: ["1", "2", "3", "4"] });
        }
      }
      const level = row.maturity!;
      const findings = row.results.map((r) => {
        const objective = pair.objectives.find((o) => o.id === r.objective_id);
        const quotes = r.evidence_quotes.map((q) => `“${q.text}”  ${q.supports}`);
        return [objective?.assessment_objective, r.result + " · " + r.reasoning, ...quotes].join(
          "\n"
        );
      });
      const criteria = Object.entries(pair.maturity)
        .filter(([, text]) => text)
        .map(([k, v]) => k.split("_")[1] + "  " + v);
      return {
        id: blindId(row),
        title: pair.id + " · " + blindId(row).slice(0, 5),
        source: pair.source,
        content: pair.content,
        description: [
          pair.control.description,
          ...findings,
          `Level ${level.assessed_level} · ${level.rationale}`,
          level.recommended_actions?.join("\n") || "No actions proposed.",
          "Maturity criteria",
          ...criteria,
        ].join("\n\n"),
        questions,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id, "en"));
  return {
    name: "reviews",
    fingerprint: digest(fingerprint(pairs) + JSON.stringify(rows)),
    sheets,
  };
}
