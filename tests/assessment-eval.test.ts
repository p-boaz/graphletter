import assert from "node:assert/strict";
import test from "node:test";
import {
  installMockModel,
  mockObjectModel,
  resetMockModel,
  failingModel,
} from "../lib/ai/testing/mock-model";
import { setCircuitBreakerOverrideForTesting } from "../lib/ai/circuit-breaker";
import {
  digest,
  payrollSource,
  verifySource,
  type Pair,
} from "../scripts/assessment-quality/cases";
import {
  approvedBudget,
  projection,
  price,
  reserve,
  type Trial,
} from "../scripts/assessment-quality/protocol";
import { labelPacket, readAnswers, worksheet } from "../scripts/assessment-quality/worksheet";
import { blindId, checkedTrials, reviewPacket } from "../scripts/assessment-quality/review";
import { score, markdown } from "../scripts/assessment-quality/score";
import { runJobs } from "../scripts/assessment-quality/runner";

const pair: Pair = {
  id: "invented/TEST",
  source: "Example",
  content: "Checked on Monday.",
  control: { id: "TEST", title: "Record", description: "An example.", target_maturity_level: null },
  objectives: [{ id: "A", scf_ao_id: "A", assessment_objective: "Date of review" }],
  maturity: { level_0_description: "No evidence", level_1_description: "One instance" },
};
const assessments = [
  {
    objective_id: "A",
    result: "pass" as const,
    confidence: 0.9,
    reasoning: "Date provided.",
    evidence_quotes: [{ text: "Monday", start: 11, end: 17, supports: "Date" }],
  },
];
const maturity = {
  assessed_level: 1,
  confidence: 0.8,
  rationale: "One dated review",
  recommended_actions: ["Check next period"],
};
const labels = { [pair.id]: { A: "pass", maturity: "1" } };

test("detects changed documents, incomplete human decisions and missing maturity criteria", () => {
  assert.throws(() => verifySource("edited", digest(pair.content), pair.id), /changed/);
  const packet = labelPacket([pair]);
  const valid = { fingerprint: packet.fingerprint, answers: labels };
  assert.deepEqual(readAnswers(packet, valid), labels);
  assert.throws(
    () => readAnswers(labelPacket([{ ...pair, content: "replacement" }]), valid),
    /different/
  );
  for (const answers of [
    {},
    { [pair.id]: { maturity: "1" } },
    { [pair.id]: { A: "maybe", maturity: "1" } },
    { [pair.id]: { A: "pass", maturity: "2" } },
  ]) {
    assert.throws(() => readAnswers(packet, { ...valid, answers }));
  }
});

test("drafts require every field and real source lines and cannot serve as answers", () => {
  const packet = labelPacket([pair]);
  const draft = { value: "pass", reason: "Monday is present.", lines: [1] };
  const input = {
    fingerprint: packet.fingerprint,
    suggestions: { [pair.id]: { A: draft, maturity: { ...draft, value: "1" } } },
  };
  assert.match(worksheet(packet, input), /"referenceMode":"ai-assisted"/);
  assert.throws(() => readAnswers(packet, input));
  assert.throws(() => worksheet(packet, { ...input, fingerprint: "other" }), /different/);
  assert.throws(() => worksheet(packet, { ...input, suggestions: {} }), /Incomplete/);
  for (const invalid of [{ lines: [2] }, { lines: [] }, { reason: " " }, { value: "maybe" }]) {
    const row = { ...input.suggestions[pair.id], A: { ...draft, ...invalid } };
    assert.throws(() => worksheet(packet, { ...input, suggestions: { [pair.id]: row } }));
  }
  assert.throws(
    () =>
      readAnswers(packet, {
        fingerprint: packet.fingerprint,
        referenceMode: "ai-assisted",
        answers: labels,
      }),
    /different/
  );
});

test("approval requires explicit dollars, respects the estimate and prices cached tokens once", () => {
  const plan = projection([pair]);
  assert.equal(plan.calls, 3);
  for (const value of [undefined, "", "-1", "0.01", "1e8", "Infinity", "NaN", "100USD", "1.001"]) {
    assert.throws(() => approvedBudget(value, plan), /approve-usd/);
  }
  const minimum = plan.budgetAtEstimatedUsageUSD;
  assert.throws(() => approvedBudget(plan.estimatedUSD.toFixed(2), plan), /reserve/);
  assert.throws(() => approvedBudget((minimum - 0.01).toFixed(2), plan), /reserve/);
  assert.equal(approvedBudget(minimum.toFixed(2), plan), minimum);
  assert.equal(approvedBudget("1.00", plan), 1);
  assert.equal(
    price({ inputTokens: 1_000_000, cachedInputTokens: 500_000, outputTokens: 10_000 }),
    1.525
  );
});

test("estimate budgets use the largest pre-job reserve including prior spend", () => {
  const next = { ...pair, id: "next/TEST" };
  const plan = projection([pair, next]);
  const cents = (value: number) => Math.ceil(value * 100) / 100;
  const second = reserve({ pair: next, track: "graphletter" });
  assert.equal(plan.estimatedInputTokens, 37_000);
  assert.equal(plan.estimatedOutputTokens, 22_000);
  assert.equal(plan.budgetAtEstimatedUsageUSD, cents(0.135 + 0.07625 + second));
  assert.equal(plan.budgetAtDoubleOutputUSD, cents(0.24 + 0.13625 + second));

  // The longest document can require more room than the final job.
  const long = { ...pair, content: "x".repeat(100_000) };
  assert.equal(
    projection([long, next]).budgetAtEstimatedUsageUSD,
    cents(reserve({ pair: long, track: "graphletter" }))
  );
  assert.throws(() => projection([{ ...pair, content: "x".repeat(272_000) }]), /Reprice/);
});

function useFakeModel(t: test.TestContext, model: ReturnType<typeof mockObjectModel>) {
  const previous = process.env;
  process.env = {
    ...previous,
    OPENAI_API_KEY: "test-only",
    OPENAI_BASE_URL: "",
    ASSESSMENT_EVIDENCE_TRUNCATION_MODE: "",
  };
  setCircuitBreakerOverrideForTesting({ allowed: false });
  installMockModel(model);
  t.after(() => {
    resetMockModel();
    setCircuitBreakerOverrideForTesting(null);
    process.env = previous;
  });
}

test("the measured path uses both production calls and a separate one-call comparison", async (t) => {
  const model = mockObjectModel([{ assessments }, maturity, { assessments, maturity }]);
  useFakeModel(t, model);
  const rows: Trial[] = [];
  await assert.rejects(
    runJobs([pair], 0.01, (row) => rows.push(row)),
    /reserve/
  );
  assert.equal(model.doGenerateCalls.length, 0);
  const spent = await runJobs([pair], 1, (row) => rows.push(row));
  assert.deepEqual(
    rows.map((r) => [r.track, r.usage.length, r.issue]),
    [
      ["graphletter", 2, null],
      ["direct", 1, null],
    ]
  );
  assert.equal(model.doGenerateCalls.length, 3);
  assert.equal(spent, 3 * price({ inputTokens: 10, cachedInputTokens: 0, outputTokens: 10 }));
  for (const call of model.doGenerateCalls) {
    assert.match(JSON.stringify(call.prompt), /Checked on Monday/);
    assert.ok(call.abortSignal);
  }
  for (const row of rows) assert.equal(row.results[0].evidence_quotes[0].text, "Monday");
});

test("provider failure keeps the row and known sibling usage, stops before the next job and never retries", async (t) => {
  const model = failingModel(new Error("Unknown bill"), 1, maturity);
  useFakeModel(t, model);
  const rows: Trial[] = [];
  await assert.rejects(
    runJobs([pair], 1, (row) => rows.push(row)),
    /lower bound/
  );
  assert.equal(rows.length, 1);
  assert.equal(model.doGenerateCalls.length, 2);
  assert.ok(rows[0].issue);
  assert.equal(rows[0].usage[0], null);
  assert.equal(rows[0].usage[1]?.inputTokens, 10);
});

function outcome(track: Trial["track"], id = pair.id): Trial {
  const usage = { inputTokens: 100, cachedInputTokens: 0, outputTokens: 30 };
  return {
    pairId: id,
    track,
    elapsedMs: 100,
    usage: track === "direct" ? [usage] : [usage, usage],
    issue: null,
    results: assessments,
    maturity,
  };
}

test("scoring refuses lost or duplicated cases, edited quotes and unknown costs", () => {
  const primary = outcome("graphletter");
  const direct = outcome("direct");
  assert.throws(() => checkedTrials([pair], [primary]), /Incomplete/);
  assert.throws(() => checkedTrials([pair], [primary, primary]), /Unexpected/);
  assert.throws(
    () => checkedTrials([pair], [primary, { ...direct, usage: [null] }]),
    /Missing usage/
  );
  assert.throws(() => checkedTrials([pair], [primary, { ...direct, results: [] }]), /Incomplete/);
  const edited = structuredClone(primary);
  edited.results[0].evidence_quotes[0].text = "Tuesday";
  assert.throws(() => checkedTrials([pair], [edited, direct]), /Invalid source quote/);
});

test("text matches, semantic support, false absence and false passes are distinct", () => {
  const cases = [{ ...pair, source: "https://example.invalid/" }];
  const baseline = structuredClone(outcome("direct"));
  baseline.results[0].result = "partial";
  baseline.results[0].confidence = 0.6;
  baseline.maturity!.assessed_level = 0;
  const rows = checkedTrials(cases, [outcome("graphletter"), baseline]);
  const packet = reviewPacket(cases, rows);
  assert.equal(packet.sheets.length, 2);
  assert.doesNotMatch(JSON.stringify(packet), /graphletter|direct/);
  const rating = {
    falseMissing: "no",
    unsupported: "no",
    reasoning: "3",
    rationale: "2",
    actions: "4",
  };
  const raw = {
    fingerprint: packet.fingerprint,
    answers: {
      [blindId(rows[0])]: {
        ...rating,
        falseMissing: "yes",
        unsupported: "yes",
        note: "private review note",
      },
      [blindId(rows[1])]: rating,
    },
  };
  const reviews = readAnswers(packet, raw);
  const truth = { [pair.id]: { A: "fail", maturity: "0" } };
  const report = score(cases, rows, truth, reviews);
  const { production: g, baseline: d } = report;
  assert.equal(g.textMatches.percent, 100);
  assert.equal(g.unsupported.matches, 1);
  assert.equal(g.falseMissing.matches, 1);
  assert.equal(g.falsePasses.matches, 1);
  assert.equal(g.matchedPasses.percent, null);
  assert.equal(g.missedPasses.percent, null);
  assert.deepEqual(report.payroll, []);
  assert.equal(g.weightedAgreement.percent, 0);
  assert.equal(d.weightedAgreement.percent, 50);
  assert.equal(d.falsePasses.percent, null);
  assert.equal(d.falseMissing.matches, 0);
  assert.equal(g.maturityBias, 1);
  assert.equal(g.withinOne.percent, 100);
  assert.equal(d.maturityExact.percent, 100);
  assert.equal(g.confidence[2].agreement.total, 1);
  assert.equal(d.confidence[1].agreement.total, 1);
  assert.deepEqual(d.prose.reasoning, [0, 0, 1, 0]);
  assert.match(markdown(report), /Hold for investigation/);
  assert.doesNotMatch(markdown(report), /private review note|Checked on Monday/);
  assert.equal(markdown(report), markdown(score(cases, rows, truth, reviews)));
});

test("blinded payroll reviews distinguish unsupported claims, silence and failed jobs", () => {
  const early = { ...pair, source: payrollSource };
  // Reuse only the scheduling key. The content and criteria remain invented.
  const late = { ...early, id: "payroll-retest/IAC-17" };
  const cases = [early, late];
  const first = structuredClone(outcome("graphletter"));
  first.results[0].result = "fail";
  first.results[0].evidence_quotes = [];
  const failed = { ...outcome("direct", late.id), issue: "No result", maturity: null };
  const rows = checkedTrials(cases, [
    first,
    outcome("direct"),
    outcome("graphletter", late.id),
    failed,
    outcome("repeat", late.id),
  ]);
  const packet = reviewPacket(cases, rows);
  assert.doesNotMatch(JSON.stringify(packet), /graphletter|direct|repeat/);
  assert.doesNotMatch(JSON.stringify(labelPacket(cases)), /removalClaim/);
  assert.equal(packet.sheets.length, 4);
  const rating = { falseMissing: "no", unsupported: "no" };
  const raw = {
    fingerprint: packet.fingerprint,
    answers: {
      [blindId(rows[0])]: { falseMissing: "no", removalClaim: "no_claim" },
      [blindId(rows[1])]: { ...rating, removalClaim: "unverified · supported" },
      [blindId(rows[2])]: { ...rating, removalClaim: "removed · supported" },
      [blindId(rows[4])]: { ...rating, removalClaim: "still granted · unsupported" },
    },
  };
  const reviews = readAnswers(packet, raw);
  raw.answers[blindId(rows[0])].removalClaim = "";
  assert.throws(() => readAnswers(packet, raw), /removalClaim/);
  const truth = { ...labels, [late.id]: { A: "pass", maturity: "1", note: "private note" } };
  const report = score(cases, rows, truth, reviews, "ai-assisted");
  assert.equal(report.referenceMode, "ai-assisted");
  assert.match(markdown(report), /AI-assisted reference decisions/);
  assert.deepEqual(report.production.matchedPasses, { matches: 1, total: 2, percent: 50 });
  assert.deepEqual(report.production.missedPasses, { matches: 1, total: 2, percent: 50 });
  assert.equal(report.production.inspect.missedPasses[0].pair, early.id);
  assert.equal(report.baseline.matchedPasses.total, 1);
  assert.equal(report.baseline.agreementIncludingFailures.percent, 50);
  assert.deepEqual(
    report.payroll.map((s) => s.method),
    ["reference", "graphletter", "direct", "reference", "graphletter", "direct", "repeat"]
  );
  assert.equal(report.payroll[5].decisions, null);
  assert.equal(report.payroll[2].removalClaim, "unverified");
  assert.equal(report.payroll[4].removalClaim, "removed");
  assert.equal(report.payroll[6].removalSupport, "unsupported");
  assert.deepEqual(report.hold, [
    late.id + " · repeat · unsupported removal claim",
    late.id + " · no usable comparison",
  ]);
  const draft = markdown(report);
  assert.match(draft, /invented\/TEST \| Graphletter \| fail \| 1 \| no_claim/);
  assert.match(draft, /One request \| unavailable \| unavailable \| unavailable \| unavailable/);
  assert.doesNotMatch(draft + JSON.stringify(report), /private note|Checked on Monday/);
});

test("a recorded failure stays in the denominator and scope disputes are isolated", () => {
  const first = {
    ...outcome("graphletter"),
    issue: "Incomplete response",
    results: [],
    maturity: null,
  };
  const rows = checkedTrials([pair], [first, outcome("direct")]);
  const reviews = { [blindId(rows[1])]: { falseMissing: "no", unsupported: "no" } };
  const report = score(
    [pair],
    rows,
    { [pair.id]: { A: "not_applicable", maturity: "1" } },
    reviews
  );
  assert.equal(report.production.agreementIncludingFailures.percent, 0);
  assert.equal(report.production.objectiveAgreement.percent, null);
  assert.equal(report.production.failures.length, 1);
  assert.equal(report.baseline.scopeDisputes.length, 1);
  assert.equal(report.baseline.weightedAgreement.percent, null);
  assert.ok(report.usd > 0);
});

test("a fresh repeat cannot inflate agreement and a changed judgment surfaces", () => {
  const primary = outcome("graphletter");
  const repeat = structuredClone(outcome("repeat"));
  repeat.results[0].result = "partial";
  repeat.maturity!.assessed_level = 0;
  const rows = [primary, outcome("direct"), repeat];
  const reviews = Object.fromEntries(
    rows.map((row) => [blindId(row), { falseMissing: "no", unsupported: "no" }])
  );
  const report = score([pair], rows, labels, reviews);
  assert.equal(report.production.objectiveAgreement.total, 1);
  assert.deepEqual(report.changes[0].changed, ["A"]);
  assert.equal(report.changes[0].maturityShift, -1);
  assert.ok(report.hold.length);
});
