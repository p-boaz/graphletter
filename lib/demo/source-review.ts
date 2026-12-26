import type {
  AssessmentObjective,
  ObjectiveAssessmentResult,
} from "@/lib/ai/assess-evidence/types";

// A rejected result can still help a reader inspect the document. Return only
// catalog questions and exact source excerpts, with no generated conclusions.
export function sourceReview(
  document: string,
  objectives: AssessmentObjective[],
  results: ObjectiveAssessmentResult[]
) {
  return objectives
    .map((objective) => {
      const matches = results.filter((result) => result.objective_id === objective.id);
      const match = matches.length === 1 ? matches[0] : null;
      const excerpts = (match?.evidence_quotes ?? [])
        .filter(
          ({ start, end, text }) =>
            start >= 0 &&
            end <= document.length &&
            text.trim() &&
            document.slice(start, end) === text
        )
        .map(({ text }) => text);
      const missingQuote =
        (match?.result === "pass" || match?.result === "partial") && !excerpts.length;
      return {
        id: objective.scf_ao_id,
        question: objective.assessment_objective,
        reason: !match ? "No unique answer" : missingQuote ? "No matching source quote" : null,
        excerpts,
      };
    })
    .sort((a, b) => Number(!!b.reason) - Number(!!a.reason));
}
export type SourceReview = ReturnType<typeof sourceReview>;
