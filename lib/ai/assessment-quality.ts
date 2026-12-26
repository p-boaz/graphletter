export interface ObjectiveAssessmentQualityInput {
  objective_id: string;
  result?: string;
  confidence: number;
  evidence_quotes?: unknown[];
}

const MIN_AVERAGE_CONFIDENCE = 0.35;

export function validateObjectiveAssessmentQuality(
  objectiveResults: ObjectiveAssessmentQualityInput[],
  objectives: readonly { id: string }[]
): { isValid: boolean; reason?: string } {
  if (!objectiveResults.length) {
    return {
      isValid: false,
      reason: "No objective assessments were generated",
    };
  }

  const expected = new Set(objectives.map(({ id }) => id));
  const ids = new Set(objectiveResults.map((result) => result.objective_id));
  if (ids.size !== objectiveResults.length || [...ids].some((id) => !expected.has(id))) {
    return { isValid: false, reason: "Duplicate or unknown objective ID" };
  }
  // A control must never pass because the model skipped a difficult objective.
  if (ids.size !== expected.size) {
    return {
      isValid: false,
      reason: `Incomplete objective coverage (${ids.size} of ${expected.size})`,
    };
  }

  const averageConfidence =
    objectiveResults.reduce((sum, result) => sum + result.confidence, 0) / objectiveResults.length;
  if (averageConfidence < MIN_AVERAGE_CONFIDENCE) {
    return {
      isValid: false,
      reason: `Average confidence too low (${Math.round(averageConfidence * 100)}%)`,
    };
  }

  const unsupportedPositiveResults = objectiveResults.filter(
    (result) =>
      (result.result === "pass" || result.result === "partial") &&
      (!Array.isArray(result.evidence_quotes) || result.evidence_quotes.length === 0)
  );
  if (unsupportedPositiveResults.length > 0) {
    return {
      isValid: false,
      reason: `${unsupportedPositiveResults.length} pass/partial objective(s) lack verified evidence spans`,
    };
  }

  return { isValid: true };
}
