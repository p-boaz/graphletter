import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/try-it-out/demo/route";
import { sourceReview } from "@/lib/demo/source-review";

test("a withheld demo keeps only catalog questions and exact source text", () => {
  const objectives = ["A", "B", "C", "D"].map((id) => ({
    id,
    scf_ao_id: "AO-" + id,
    assessment_objective: "Check " + id,
  }));
  const answer = {
    objective_id: "A",
    result: "pass" as const,
    reasoning: "untrusted reasoning",
    confidence: 0.9,
    evidence_quotes: [{ start: 0, end: 6, text: "Monday", supports: "untrusted interpretation" }],
  };
  const result = sourceReview("Monday is the review date.", objectives, [
    answer,
    {
      ...answer,
      objective_id: "B",
      evidence_quotes: [{ start: 0, end: 7, text: "Tuesday", supports: "invalid" }],
    },
    { ...answer, objective_id: "C" },
    { ...answer, objective_id: "C" },
    { ...answer, objective_id: "unknown" },
  ]);
  assert.deepEqual(result[0], {
    id: "AO-B",
    question: "Check B",
    reason: "No matching source quote",
    excerpts: [],
  });
  assert.equal(result[1].reason, "No unique answer");
  assert.equal(result[2].reason, "No unique answer");
  assert.deepEqual(result[3].excerpts, ["Monday"]);
  assert.doesNotMatch(JSON.stringify(result), /Tuesday|untrusted|unknown|confidence|pass/);
});

test("the public demo refuses to run when source verification is disabled", async () => {
  const previous = process.env.ASSESSMENT_EVIDENCE_TRUNCATION_MODE;
  try {
    process.env.ASSESSMENT_EVIDENCE_TRUNCATION_MODE = "legacy";
    const response = await POST(
      new NextRequest("http://localhost/api/try-it-out/demo", {
        method: "POST",
        body: JSON.stringify({ sampleId: "crypto-key-mgmt" }),
      })
    );
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "Source verification is unavailable." });
  } finally {
    if (previous === undefined) delete process.env.ASSESSMENT_EVIDENCE_TRUNCATION_MODE;
    else process.env.ASSESSMENT_EVIDENCE_TRUNCATION_MODE = previous;
  }
});
