import { validateObjectiveAssessmentQuality } from "@/lib/ai/assessment-quality";
import { summarizeObjectives } from "@/lib/assessments/summary";
import { assessmentTruncationKillSwitchEnabled } from "./contract";
import { assessMaturityLevel } from "./maturity-assessment";
import { assessAgainstObjectives } from "./objective-assessment";
import type {
  AssessmentLogContext,
  AssessmentObjective,
  ImagePayload,
  MaturityLevels,
} from "./types";

// The live demo, benchmark and saved assessments share this step. Only the
// signed-in workflow looks up prior results and persists new assessments.
export async function evaluateControl(
  content: string,
  image: ImagePayload,
  control: { id: string; title: string; description: string; target_maturity_level: number | null },
  objectives: AssessmentObjective[],
  maturity: MaturityLevels | null,
  context: AssessmentLogContext
) {
  if (!objectives.length) throw new Error("Missing assessment objectives");
  const [objectiveResults, maturityAssessment] = await Promise.all([
    assessAgainstObjectives(content, image, objectives, control.title, control.description, {
      ...context,
      objectiveIds: objectives.map((o) => o.id),
    }),
    maturity
      ? assessMaturityLevel(
          content,
          image,
          control.id,
          control.title,
          control.description,
          maturity,
          control.target_maturity_level,
          context
        )
      : null,
  ]);
  context.abortSignal?.throwIfAborted();
  const quality = assessmentTruncationKillSwitchEnabled()
    ? { isValid: true }
    : validateObjectiveAssessmentQuality(objectiveResults, objectives);
  const enhancedObjectiveResults = objectiveResults.map((result) => {
    const objective = objectives.find((o) => o.id === result.objective_id);
    return {
      scf_ao_id: objective?.scf_ao_id,
      assessment_objective: objective?.assessment_objective,
      assessment_procedure: objective?.assessment_procedure,
      expected_results: objective?.expected_results,
      result: result.result,
      confidence: result.confidence,
      reasoning: result.reasoning,
      evidence_quotes: result.evidence_quotes,
    };
  });
  return {
    objectiveResults,
    enhancedObjectiveResults,
    maturityAssessment,
    quality,
    summary: summarizeObjectives(objectiveResults),
  };
}
