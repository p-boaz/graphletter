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

export function projection(pairs: Pair[]) {
  const plan = jobs(pairs);
  const estimates = plan.map(({ track }) =>
    track === "direct"
      ? { inputTokens: 6_500, outputTokens: 4_000, cachedInputTokens: 0 }
      : { inputTokens: 12_000, outputTokens: 7_000, cachedInputTokens: 0 }
  );
  const total = (factor: number) =>
    Number(
      estimates
        .reduce((n, u) => n + price({ ...u, outputTokens: u.outputTokens * factor }), 0)
        .toFixed(2)
    );
  return {
    corpus: fingerprint(pairs),
    ...assessmentContractMetadata(),
    rates,
    cases: pairs.length,
    repeats: plan.filter((j) => j.track === "repeat").length,
    calls: plan.reduce((sum, j) => sum + expectedCalls(j.track), 0),
    estimatedUSD: total(1),
    doubleOutputUSD: total(2),
  };
}
export function approvedBudget(value: string | undefined, estimate: number) {
  if (
    !value ||
    !/^\d+(\.\d{1,2})?$/.test(value) ||
    !Number.isFinite(Number(value)) ||
    Number(value) < estimate
  ) {
    throw new Error("Review the estimate and supply a per-run --approve-usd amount covering it.");
  }
  return Number(value);
}
