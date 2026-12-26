export type OverallVerdict = "pass" | "fail" | "partial" | "not_applicable";

// Shared by the stored assessment, live demo and expanded results.
export function summarizeObjectives(rows: readonly { result: string; confidence: number }[]) {
  const passed = rows.filter((row) => row.result === "pass").length;
  const total = rows.filter((row) => row.result !== "not_applicable").length;
  const confidence = rows.length
    ? rows.reduce((sum, row) => sum + row.confidence, 0) / rows.length
    : 0;
  let overall: OverallVerdict = "fail";
  if (!total) overall = "not_applicable";
  else if (passed === total) overall = "pass";
  else if (passed > 0) overall = "partial";
  return {
    passed,
    total,
    confidence,
    overall,
    passRatePercent: total ? Math.round((passed / total) * 100) : null,
  };
}
