import assert from "node:assert/strict";
import test from "node:test";
import { validateObjectiveAssessmentQuality } from "@/lib/ai/assessment-quality";

test("accepts strong objective coverage and confidence", () => {
  const result = validateObjectiveAssessmentQuality(
    [
      { objective_id: "ao-1", result: "pass", confidence: 0.9, evidence_quotes: [{}] },
      { objective_id: "ao-2", result: "partial", confidence: 0.8, evidence_quotes: [{}] },
      { objective_id: "ao-3", result: "fail", confidence: 0.7, evidence_quotes: [] },
    ],
    [{ id: "ao-1" }, { id: "ao-2" }, { id: "ao-3" }]
  );

  assert.equal(result.isValid, true);
});

test("a missing objective cannot turn a control into a pass", () => {
  const result = validateObjectiveAssessmentQuality(
    [
      { objective_id: "ao-1", result: "pass", confidence: 0.9, evidence_quotes: [{}] },
      { objective_id: "ao-2", result: "pass", confidence: 0.8, evidence_quotes: [{}] },
    ],
    [{ id: "ao-1" }, { id: "ao-2" }, { id: "ao-3" }]
  );

  assert.equal(result.isValid, false);
  assert.match(result.reason || "", /coverage/i);
});

test("rejects low average confidence", () => {
  const result = validateObjectiveAssessmentQuality(
    [
      { objective_id: "ao-1", result: "fail", confidence: 0.2 },
      { objective_id: "ao-2", result: "fail", confidence: 0.3 },
      { objective_id: "ao-3", result: "fail", confidence: 0.4 },
    ],
    [{ id: "ao-1" }, { id: "ao-2" }, { id: "ao-3" }]
  );

  assert.equal(result.isValid, false);
  assert.match(result.reason || "", /confidence/i);
});

test("rejects pass or partial objectives without verified evidence spans", () => {
  const result = validateObjectiveAssessmentQuality(
    [
      { objective_id: "ao-1", result: "pass", confidence: 0.9, evidence_quotes: [] },
      { objective_id: "ao-2", result: "partial", confidence: 0.8 },
      { objective_id: "ao-3", result: "fail", confidence: 0.7, evidence_quotes: [] },
    ],
    [{ id: "ao-1" }, { id: "ao-2" }, { id: "ao-3" }]
  );

  assert.equal(result.isValid, false);
  assert.match(result.reason || "", /verified evidence/i);
});

test("a fabricated or duplicate ID cannot inflate objective coverage", () => {
  for (const id of ["a", "unknown"]) {
    const quality = validateObjectiveAssessmentQuality(
      ["a", id].map((objective_id) => ({ objective_id, result: "fail", confidence: 1 })),
      [{ id: "a" }, { id: "b" }]
    );
    assert.equal(quality.isValid, false);
    assert.match(quality.reason ?? "", /duplicate or unknown/i);
  }
});
