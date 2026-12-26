import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  appendAIAssessmentLog,
  readAIAssessmentLogs,
  type AIAssessmentLogEntry,
} from "./assessment-logging";

const event: Omit<AIAssessmentLogEntry, "id" | "timestamp"> = {
  requestId: randomUUID(),
  scope: "ai_call",
  status: "success",
  prompt: { user: "private input" },
  metadata: { call: "assessAgainstObjectives", mappedAssessments: ["private decision"] },
  response: { usage: { inputTokens: 52, outputTokens: 15 }, object: "private response" },
  error: "private error",
  evidenceId: "private id",
  evidenceContentHash: "private hash",
};

test("deployment diagnostics omit evidence and never append to local probe logs", async (t) => {
  const info = t.mock.method(console, "info", () => {});
  const previous = { ...process.env };
  try {
    process.env = { ...process.env, NODE_ENV: "production", LOG_LEVEL: "info" };
    await appendAIAssessmentLog(event);
    assert.equal(info.mock.callCount(), 1);
    const line = String(info.mock.calls[0].arguments[0]);
    assert.doesNotMatch(line, /private/);
    assert.match(line, /assessAgainstObjectives/);
    assert.equal(JSON.parse(line).response.usage.inputTokens, 52);
    assert.deepEqual(await readAIAssessmentLogs(), []);
    process.env = { ...process.env, NODE_ENV: "development" };
    assert.deepEqual(await readAIAssessmentLogs({ requestId: event.requestId }), []);
    await appendAIAssessmentLog(event);
    const rows = await readAIAssessmentLogs({
      requestId: event.requestId,
      evidenceContentHash: event.evidenceContentHash,
    });
    assert.equal(rows.length, 1);
    assert.doesNotMatch(JSON.stringify(rows), /private/);
    assert.deepEqual(rows[0].response?.usage, event.response?.usage);
  } finally {
    process.env = previous;
  }
});
