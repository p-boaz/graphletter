import { z } from "zod";
import {
  EvidenceSpanSchema,
  assessmentContractMetadata,
} from "../../lib/ai/assess-evidence/contract";
import { fingerprint, type Pair } from "./cases";
import { verdicts } from "./worksheet";

const repeats = [
  "password-standard/IAC-02",
  "third-party-risk-management/TPM-08",
  "payroll-decisions/IAC-17",
  "payroll-retest/IAC-17",
];
export type Track = "graphletter" | "direct" | "repeat";
export interface Job {
  pair: Pair;
  track: Track;
}

export function jobs(pairs: Pair[]): Job[] {
  const primary = pairs.flatMap((pair) => [
    { pair, track: "graphletter" as const },
    { pair, track: "direct" as const },
  ]);
  return [
    ...primary,
    ...pairs
      .filter((p) => repeats.includes(p.id))
      .map((pair) => ({ pair, track: "repeat" as const })),
  ];
}

const tokens = z.number().int().nonnegative();
export const usageSchema = z
  .object({ inputTokens: tokens, outputTokens: tokens, cachedInputTokens: tokens.default(0) })
  .refine((u) => u.cachedInputTokens <= u.inputTokens && u.inputTokens > 0);
export type Usage = z.infer<typeof usageSchema>;

export const finding = z.object({
  objective_id: z.string(),
  result: z.enum(verdicts),
  confidence: z.number().min(0).max(1),
  reasoning: z.string(),
  evidence_quotes: z.array(EvidenceSpanSchema),
});
export const maturity = z.object({
  assessed_level: z.number().int().min(0).max(5),
  confidence: z.number().min(0).max(1),
  rationale: z.string(),
  recommended_actions: z.array(z.string()).optional(),
});
export const trialSchema = z.object({
  pairId: z.string(),
  track: z.enum(["graphletter", "direct", "repeat"]),
  elapsedMs: tokens,
  usage: z.array(usageSchema.nullable()),
  issue: z.string().nullable(),
  results: z.array(
    finding.extend({ rejected_evidence_quotes: z.array(EvidenceSpanSchema).optional() })
  ),
  maturity: maturity.nullable(),
});
export type Trial = z.infer<typeof trialSchema>;

// USD per million standard tokens. Review against the provider's rate card before a run.
export const rates = { model: "gpt-5.4", input: 2.5, cached: 0.25, output: 15 };
export function price(u: Usage) {
  return (
    ((u.inputTokens - u.cachedInputTokens) * rates.input +
      u.cachedInputTokens * rates.cached +
      u.outputTokens * rates.output) /
    1_000_000
  );
}
export function cost(row: Trial) {
  return row.usage.reduce((n, u) => n + (u ? price(u) : 0), 0);
}
export function expectedCalls(track: Track) {
  return track === "direct" ? 1 : 2;
}
export function knownUsage(row: Trial) {
  return row.usage.length === expectedCalls(row.track) && row.usage.every(Boolean);
}

export const maxOutput = 16_000;

// Keep a reserve for the next whole job, with one input token per byte plus
// prompt overhead. This local stop rule is not a provider-side billing limit.
export function reserve({ pair, track }: Job) {
  const inputTokens = Buffer.byteLength(JSON.stringify(pair)) + 16_384;
  if (inputTokens > 272_000) throw new Error("Reprice long-context calls before use");
  return (
    expectedCalls(track) * price({ inputTokens, outputTokens: maxOutput, cachedInputTokens: 0 })
  );
}

export function projection(pairs: Pair[]) {
  const plan = jobs(pairs);
  const estimates = plan.map(({ track }) =>
    track === "direct"
      ? { inputTokens: 6_500, outputTokens: 4_000, cachedInputTokens: 0 }
      : { inputTokens: 12_000, outputTokens: 7_000, cachedInputTokens: 0 }
  );
  function scenario(factor: number) {
    let spent = 0;
    let required = 0;
    for (const [i, job] of plan.entries()) {
      // The runner checks the next job before it records that job's usage.
      required = Math.max(required, spent + reserve(job));
      const usage = estimates[i];
      spent += price({ ...usage, outputTokens: usage.outputTokens * factor });
    }
    return { cost: Number(spent.toFixed(2)), budget: Math.ceil(required * 100) / 100 };
  }
  const expected = scenario(1);
  const doubled = scenario(2);
  return {
    corpus: fingerprint(pairs),
    ...assessmentContractMetadata(),
    rates,
    cases: pairs.length,
    repeats: plan.filter((j) => j.track === "repeat").length,
    calls: plan.reduce((sum, j) => sum + expectedCalls(j.track), 0),
    estimatedInputTokens: estimates.reduce((sum, u) => sum + u.inputTokens, 0),
    estimatedOutputTokens: estimates.reduce((sum, u) => sum + u.outputTokens, 0),
    estimatedUSD: expected.cost,
    budgetAtEstimatedUsageUSD: expected.budget,
    doubleOutputUSD: doubled.cost,
    budgetAtDoubleOutputUSD: doubled.budget,
  };
}
export function approvedBudget(value: string | undefined, plan: ReturnType<typeof projection>) {
  if (
    !value ||
    !/^\d+(\.\d{1,2})?$/.test(value) ||
    !Number.isFinite(Number(value)) ||
    Number(value) < plan.budgetAtEstimatedUsageUSD
  ) {
    throw new Error(
      `Review the estimate. This schedule needs explicit --approve-usd approval of at least $${plan.budgetAtEstimatedUsageUSD.toFixed(2)} including the reserve.`
    );
  }
  return Number(value);
}
