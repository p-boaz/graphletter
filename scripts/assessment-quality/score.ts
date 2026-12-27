import { payrollSource, type Pair } from "./cases";
import { cost, type Trial } from "./protocol";
import { blindId, removalRatings } from "./review";
import type { Answers } from "./worksheet";

function rate(matches: number, total: number) {
  return { matches, total, percent: total ? Number(((100 * matches) / total).toFixed(1)) : null };
}
function verdictIndex(result: string) {
  return ["fail", "partial", "pass"].indexOf(result);
}

function metrics(pairs: Pair[], rows: Trial[], labels: Answers, reviews: Answers) {
  const accepted = rows.filter((row) => !row.issue);
  const failures = rows
    .filter((row) => row.issue)
    .map((row) => ({ case: row.pairId, reason: row.issue }));
  const decisions = accepted.flatMap((row) =>
    row.results.map((o) => ({
      pair: row.pairId,
      id: o.objective_id,
      expected: labels[row.pairId][o.objective_id],
      actual: o.result,
      confidence: o.confidence,
    }))
  );
  const differences = decisions.filter((d) => d.expected !== d.actual);
  const comparable = decisions.filter(
    (d) => verdictIndex(d.expected) >= 0 && verdictIndex(d.actual) >= 0
  );
  const severity = comparable.reduce(
    (n, d) => n + Math.abs(verdictIndex(d.expected) - verdictIndex(d.actual)),
    0
  );
  const gaps = accepted.map(
    (row) => row.maturity!.assessed_level - Number(labels[row.pairId].maturity)
  );
  const ratings = accepted.map((row) => reviews[blindId(row)]);
  const findings = rows.flatMap((r) => r.results);
  const verified = findings.reduce((n, o) => n + o.evidence_quotes.length, 0);
  const rejected = findings.reduce((n, o) => n + (o.rejected_evidence_quotes?.length ?? 0), 0);
  const confidence = [
    [0, 0.6],
    [0.6, 0.9],
    [0.9, 1.01],
  ].map(([from, to]) => {
    const group = decisions.filter((d) => d.confidence >= from && d.confidence < to);
    return {
      from,
      agreement: rate(group.filter((d) => d.expected === d.actual).length, group.length),
    };
  });
  const falsePasses = differences.filter((d) => d.actual === "pass");
  const referencePasses = decisions.filter((d) => d.expected === "pass");
  const missedPasses = referencePasses.filter((d) => d.actual !== "pass");
  const falseMissing = accepted
    .filter((_, i) => ratings[i].falseMissing === "yes")
    .map((r) => r.pairId);
  const unsupported = accepted
    .filter((_, i) => ratings[i].unsupported === "yes")
    .map((r) => r.pairId);
  const ms = rows.map((row) => row.elapsedMs).sort((a, b) => a - b);
  const usd = rows.reduce((n, r) => n + cost(r), 0);
  const exact = decisions.length - differences.length;
  return {
    delivered: rate(accepted.length, rows.length),
    failures,
    objectiveAgreement: rate(exact, decisions.length),
    agreementIncludingFailures: rate(
      exact,
      pairs.reduce((n, p) => n + p.objectives.length, 0)
    ),
    weightedAgreement: rate(2 * comparable.length - severity, 2 * comparable.length),
    scopeDisputes: differences.filter((d) => [d.expected, d.actual].includes("not_applicable")),
    falsePasses: rate(falsePasses.length, decisions.filter((d) => d.actual === "pass").length),
    matchedPasses: rate(referencePasses.length - missedPasses.length, referencePasses.length),
    missedPasses: rate(missedPasses.length, referencePasses.length),
    falseMissing: rate(falseMissing.length, accepted.length),
    textMatches: rate(verified, verified + rejected),
    unsupported: rate(unsupported.length, ratings.filter((r) => r.unsupported).length),
    maturityExact: rate(gaps.filter((d) => !d).length, gaps.length),
    withinOne: rate(gaps.filter((d) => Math.abs(d) <= 1).length, gaps.length),
    maturityBias: gaps.length
      ? Number((gaps.reduce((sum, d) => sum + d, 0) / gaps.length).toFixed(3))
      : null,
    confidence,
    prose: Object.fromEntries(
      ["reasoning", "rationale", "actions"].map((field) => [
        field,
        [1, 2, 3, 4].map((band) => ratings.filter((r) => Number(r[field]) === band).length),
      ])
    ),
    latencyMs: {
      median: ms[Math.ceil(ms.length / 2) - 1],
      p95: ms[Math.ceil(ms.length * 0.95) - 1],
    },
    usd: Number(usd.toFixed(5)),
    meanUSD: rows.length ? Number((usd / rows.length).toFixed(5)) : null,
    inspect: {
      falseMissing,
      unsupported,
      falsePasses,
      missedPasses,
      differences,
      maturity: accepted.flatMap((r, i) => (gaps[i] ? [{ case: r.pairId, gap: gaps[i] }] : [])),
    },
  };
}

// Keep each packet beside its reference. Never export a reviewer's free-form notes.
function payrollStages(pairs: Pair[], rows: Trial[], labels: Answers, reviews: Answers) {
  return pairs
    .filter((p) => p.source === payrollSource)
    .flatMap((pair) => {
      const reference = labels[pair.id];
      return [
        {
          id: pair.id,
          method: "reference" as const,
          decisions: Object.fromEntries(pair.objectives.map(({ id }) => [id, reference[id]])),
          maturity: Number(reference.maturity),
          removalClaim: null,
          removalSupport: null,
        },
        ...rows
          .filter((row) => row.pairId === pair.id)
          .map((row) => {
            const removal = row.issue
              ? null
              : removalRatings.get(reviews[blindId(row)].removalClaim);
            return {
              id: pair.id,
              method: row.track,
              decisions: row.issue
                ? null
                : Object.fromEntries(row.results.map((r) => [r.objective_id, r.result])),
              maturity: row.issue ? null : row.maturity!.assessed_level,
              removalClaim: removal?.claim ?? null,
              removalSupport: removal?.support ?? null,
            };
          }),
      ];
    });
}

export function score(
  pairs: Pair[],
  rows: Trial[],
  labels: Answers,
  reviews: Answers,
  referenceMode: "manual" | "ai-assisted" = "manual"
) {
  const primary = rows.filter((r) => r.track === "graphletter");
  const direct = rows.filter((r) => r.track === "direct");
  const repeats = rows.filter((r) => r.track === "repeat");
  const production = metrics(pairs, primary, labels, reviews);
  const baseline = metrics(pairs, direct, labels, reviews);
  const payroll = payrollStages(pairs, rows, labels, reviews);
  const changes = repeats.map((row) => {
    const first = primary.find((r) => r.pairId === row.pairId)!;
    if (first.issue || row.issue) return { id: row.pairId, issue: first.issue || row.issue };
    const changed = row.results.filter(
      (r) => first.results.find((o) => o.objective_id === r.objective_id)?.result !== r.result
    );
    const review = reviews[blindId(row)];
    return {
      id: row.pairId,
      agreement: rate(row.results.length - changed.length, row.results.length),
      changed: changed.map((o) => o.objective_id),
      maturityShift: row.maturity!.assessed_level - first.maturity!.assessed_level,
      falseMissing: review.falseMissing === "yes",
      unsupported: review.unsupported === "yes",
    };
  });
  const hold = [
    ...production.failures.map((f) => f.case + " · no usable result"),
    ...production.inspect.falsePasses.map((f) => f.pair + " · unsupported pass on " + f.id),
    ...production.inspect.falseMissing.map((id) => id + " · false claim of missing evidence"),
    ...production.inspect.unsupported.map((id) => id + " · unsupported citation"),
    ...payroll
      .filter((stage) => stage.removalSupport === "unsupported")
      .map((stage) => stage.id + " · " + stage.method + " · unsupported removal claim"),
    ...production.inspect.maturity
      .filter((item) => Math.abs(item.gap) > 1)
      .map((item) => item.case + " · maturity differs by more than one level"),
    ...primary
      .filter(
        (row) =>
          !row.issue &&
          ["reasoning", "rationale", "actions"].some((k) => reviews[blindId(row)][k] === "1")
      )
      .map((r) => r.pairId + " · incorrect feedback"),
    ...changes
      .filter(
        (c) => c.issue || c.changed?.length || c.maturityShift || c.falseMissing || c.unsupported
      )
      .map((c) => c.id + " · check repeat"),
    ...baseline.failures.map((f) => f.case + " · no usable comparison"),
  ];
  const totals = rows.reduce((n, row) => n + cost(row), 0);
  return {
    referenceMode,
    production,
    baseline,
    payroll,
    changes,
    hold,
    usd: Number(totals.toFixed(5)),
    repeatUSD: Number(repeats.reduce((n, r) => n + cost(r), 0).toFixed(5)),
  };
}

function show(r: ReturnType<typeof rate>) {
  return r.total ? `${r.matches}/${r.total} (${r.percent}%)` : "No observations";
}

function payrollTable(stages: ReturnType<typeof payrollStages>) {
  if (!stages.length) return [];
  const objectives = Object.keys(stages[0].decisions!);
  const methods = {
    reference: "Reviewer",
    graphletter: "Graphletter",
    direct: "One request",
    repeat: "Repeat",
  };
  return [
    "## Payroll review as evidence arrives",
    "",
    "Each stage adds records to the same review. A no_claim rating means the finding makes no claim about removal.",
    "",
    `| Stage | Method | ${objectives.join(" | ")} | Maturity | Removal claim | Support |`,
    `|---|---|${"---|".repeat(objectives.length)}---:|---|---|`,
    ...stages.map((s) => {
      const verdicts = objectives.map((id) => s.decisions?.[id] ?? "unavailable");
      const absent = s.method === "reference" ? "n/a" : "unavailable";
      return `| ${s.id} | ${methods[s.method]} | ${verdicts.join(" | ")} | ${s.maturity ?? "unavailable"} | ${s.removalClaim ?? absent} | ${s.removalSupport ?? absent} |`;
    }),
    "",
  ];
}

// No evidence text or free-form reviewer notes in the shareable draft.
export function markdown(report: ReturnType<typeof score>) {
  const { production: g, baseline: d } = report;
  const rows = [
    ["Usable results", g.delivered, d.delivered],
    ["Objective agreement on usable results", g.objectiveAgreement, d.objectiveAgreement],
    [
      "Objective agreement across scheduled cases",
      g.agreementIncludingFailures,
      d.agreementIncludingFailures,
    ],
    ["Severity-weighted agreement", g.weightedAgreement, d.weightedAgreement],
    ["False passes among passes", g.falsePasses, d.falsePasses],
    ["Reference passes matched on usable results", g.matchedPasses, d.matchedPasses],
    ["Reference passes missed on usable results", g.missedPasses, d.missedPasses],
    ["Assessments with false absence claims", g.falseMissing, d.falseMissing],
    ["Quotes located in the supplied text", g.textMatches, d.textMatches],
    ["Cited assessments with an unsupported quote", g.unsupported, d.unsupported],
    ["Exact maturity level", g.maturityExact, d.maturityExact],
    ["Within one maturity level", g.withinOne, d.withinOne],
  ] as const;
  return [
    "# Assessment review · draft",
    "",
    report.referenceMode === "ai-assisted"
      ? "**AI-assisted reference decisions.** A reviewer could see AI suggestions for every case. Agreement here cannot establish accuracy against independent human judgments."
      : "A reviewer supplied reference decisions using the blank worksheet.",
    "",
    report.hold.length
      ? "Hold for investigation."
      : "No blocking errors observed under the proposed review rules. Human sign-off remains pending.",
    "",
    "| Measure | Graphletter | One model request |",
    "|---|---:|---:|",
    ...rows.map(([label, a, b]) => `| ${label} | ${show(a)} | ${show(b)} |`),
    `| Mean signed maturity error | ${g.maturityBias ?? "n/a"} | ${d.maturityBias ?? "n/a"} |`,
    `| Scope disagreements | ${g.scopeDisputes.length} | ${d.scopeDisputes.length} |`,
    ...g.confidence.map(
      (bucket, i) =>
        `| Agreement from ${bucket.from} confidence to the next boundary | ${show(bucket.agreement)} | ${show(d.confidence[i].agreement)} |`
    ),
    ...Object.keys(g.prose).map(
      (key) =>
        `| ${key} · counts for bands 1 through 4 | ${g.prose[key].join(" / ")} | ${d.prose[key].join(" / ")} |`
    ),
    `| Median / 95th percentile time in ms | ${g.latencyMs.median} / ${g.latencyMs.p95} | ${d.latencyMs.median} / ${d.latencyMs.p95} |`,
    `| Mean cost in USD | ${g.meanUSD} | ${d.meanUSD} |`,
    `| Cost in USD | ${g.usd} | ${d.usd} |`,
    "",
    `Total usage cost was $${report.usd}, including $${report.repeatUSD} for repeat checks.`,
    "",
    ...payrollTable(report.payroll),
    "## Repeat checks",
    "",
    ...report.changes.map(
      (c) =>
        `- ${c.id} · ${c.agreement ? show(c.agreement) + " agreement, maturity shift " + c.maturityShift : "unavailable"}`
    ),
    "",
    "## Review before publication",
    "",
    ...report.hold.map((item) => "- " + item),
    "",
    "Quote matches check the source text. A separate human review checks support. The sample does not estimate performance in an audit or deployment.",
    "",
  ].join("\n");
}
