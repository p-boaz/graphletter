import assert from "node:assert/strict";
import test from "node:test";
import { summarizeObjectives } from "@/lib/assessments/summary";

function summarize(...results: string[]) {
  return summarizeObjectives(results.map((result) => ({ result, confidence: 0.75 })));
}

test("use the applicable denominator in the headline and verdict", () => {
  assert.deepEqual(summarize("pass", "fail", "not_applicable"), {
    passed: 1,
    total: 2,
    passRatePercent: 50,
    overall: "partial",
    confidence: 0.75,
  });
  assert.equal(summarize("pass", "not_applicable").overall, "pass");
  assert.equal(summarize("partial", "fail").overall, "fail");
  assert.equal(summarize("pass", "partial", "pass").passRatePercent, 67);
});

test("no applicable objectives has no pass percentage", () => {
  for (const result of [summarize(), summarize("not_applicable")]) {
    assert.equal(result.total, 0);
    assert.equal(result.passRatePercent, null);
    assert.equal(result.overall, "not_applicable");
  }
});

test("confidence averages the judgments including scope decisions", () => {
  assert.equal(
    summarizeObjectives([
      { result: "pass", confidence: 1 },
      { result: "not_applicable", confidence: 0.5 },
    ]).confidence,
    0.75
  );
});
