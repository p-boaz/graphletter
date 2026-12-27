# What Graphletter has measured

**Control assessment quality has no published accuracy score.** [Issue #55](https://github.com/p-boaz/graphletter/issues/55) tracks the human review and paid comparison. The 28 matches in 45 public documents below measure which document type the classifier selected. They say nothing about whether a finding was correct.

## Assessment quality

The question is whether a reviewer can rely on a finding, including a claim that a record contains no evidence of a requirement. The [historical probe](../data/gitlab-benchmark/assessment-probe-eyeball-sheet-v2.md) records individual examples after the [evidence architecture change](adr/001-assessment-evidence-architecture.md). It has no independent set of reference decisions. It cannot establish a change in accuracy.

### Prepare the review for free

Use Node.js 24 and the version of pnpm in `package.json`. From the repository root, run

```sh
pnpm install --frozen-lockfile
pnpm eval:assessment prepare
pnpm eval:assessment estimate
```

Preparation downloads the pinned GitLab handbook files once, verifies their contents and checks the catalog against its recorded checksums. It uses no database or model. Open `scripts/out/assessment-quality/labels.html` locally. Follow the [review rubric](ASSESSMENT-RUBRIC.md) and save the answers before closing. An updated source or control requires a new review.

| Input                                                               | Cases | Why include it                                                                                                  |
| ------------------------------------------------------------------- | ----: | --------------------------------------------------------------------------------------------------------------- |
| [Ten public documents](../fixtures/assessment-quality/sources.json) |    20 | Examine findings across document types, lengths and control families.                                           |
| [One synthetic payroll review](../public/samples/access-review/)    |     4 | Add the policy, permissions, decisions and retest in stages. Check which claims change when new records appear. |

Each case is a document or packet paired with one control. The original set has 144 objective decisions and 24 maturity levels. The synthetic stages are related observations. This selection is small and deliberate. It does not represent all users, organizations or frameworks.

The [case loader](../scripts/assessment-quality/cases.ts) checks the evidence request mappings and uses stable SCF objective identifiers in place of installation-specific database identifiers. It preserves the original Markdown, including front matter, to keep quotes reproducible. The selected catalog rows supply objective statements and maturity criteria. They supply no additional procedures, expected results or organization-specific maturity targets.

### Optional AI-assisted review

Use a separate worksheet if reviewers want to see AI suggestions before making their decisions. This measures agreement with an AI-assisted reference set. It cannot establish independent human accuracy.

Prepare a local JSON file containing the `fingerprint` of the blank worksheet (the `corpus` value from `estimate`) and a `suggestions` object. Use case IDs as keys. Each case needs an entry for every objective ID and one for `maturity`. Each entry supplies a permitted `value` as a string, a `reason` and a `lines` array. Count lines from 1 in the exact source text, including headings and blank lines. Cite at least one nonblank line for each decision.

For example, one entry for an invented objective could be

```json
{ "value": "partial", "reason": "The record gives a date but no reviewer.", "lines": [3] }
```

```sh
pnpm eval:assessment prepare --drafts /path/to/drafts.json
```

Open `scripts/out/assessment-quality/ai-assisted.html`. The command checks the file locally. It does not generate suggestions or send evidence to a provider. Check the cited lines and select a rating for each question. You can accept remaining suggestions for one case without replacing your edits. **Save answers** exports `ai-assisted-labels.json`. **Resume** requires the same evidence and suggestions. The run record keeps the draft fingerprint. The report identifies the whole set as AI-assisted even if the reviewer changes every rating.

### Compare two methods

- **Graphletter** uses the same [objective and maturity functions](../lib/ai/assess-evidence/evaluate-control.ts) as new assessments. Each pair gets two concurrent calls. The harness bypasses stored results, database writes, provider health updates and retries.
- **Direct comparison** asks the same model for both decisions in one request with the same evidence, objectives and maturity criteria. Both methods use the same quote verifier and structural checks. This comparison measures the entire assessment approach, including the difference in request count.
- **Repeats** make fresh Graphletter calls for four selected cases. They measure stability separately. They do not increase the primary sample size.

The result measures control feedback given prepared text and a selected control. File extraction, image interpretation, routing, storage, access export completeness and end-to-end website latency are outside the test.

### Spending and execution

`estimate` prints the current revision, source fingerprint, rates, token estimates and a plan code. The initial schedule has 80 model requests. Estimates assume no cached input savings. Check [the configured rates](../scripts/assessment-quality/protocol.ts) against [OpenAI’s model pricing](https://developers.openai.com/api/docs/models/gpt-5.4) before approving a run.

| Scenario                | Projected cost    | Budget needed to start every job at that usage |
| ----------------------- | ----------------- | ---------------------------------------------- |
| Expected usage          | `estimatedUSD`    | `budgetAtEstimatedUsageUSD`                    |
| Twice the output tokens | `doubleOutputUSD` | `budgetAtDoubleOutputUSD`                      |

Before each job, the runner checks the cost so far plus a reserve for that job. The budget column shows the largest such sum, rounded up to the next cent. The runner rejects budgets below `budgetAtEstimatedUsageUSD` before the first request. The reserve is not an extra charge. Actual usage can exceed either scenario and stop a run early.

```sh
pnpm eval:assessment validate --labels /path/to/labels.json
```

**The next command spends money.** Review the estimate and obtain explicit approval from the person responsible for the provider account before each run. Set the OpenAI key in the environment or `.env.local`. Use a new lowercase run name. Supply the plan code and approved amount in dollars.

```sh
pnpm eval:assessment run --id "$RUN_NAME" --labels /path/to/labels.json --plan "$PLAN_CODE" --approve-usd "$APPROVED_USD"
```

The [runner](../scripts/assessment-quality/runner.ts) rejects incomplete labels, changed sources, unpriced configurations and reused run names. It reserves room for each next job and stops if usage is unknown. This is a local spending check. Provider billing can differ. Inspect `results.jsonl` if a run stops. An interrupted run cannot produce a complete score. Review the cost already incurred before any new run.

### Review results offline

Open `scripts/out/assessment-quality/<run-name>/reviews.html`. Check the findings without seeing which method produced them. Save the review file. The `review` subcommand can regenerate this worksheet from a completed run. Both commands below use local data only.

```sh
pnpm eval:assessment review --id "$RUN_NAME"
pnpm eval:assessment score --id "$RUN_NAME" --reviews /path/to/reviews.json
```

The run directory contains a draft `report.md`, a detailed `report.json` and the private ratings. No command publishes a result. Keep source files, output and notes local.

- Report agreement on usable results and across all scheduled objectives. Recorded failures count against the latter. Missing jobs, duplicate records and changed quotes invalidate the report.
- The weighted score deducts two points for a pass versus fail and one for an adjacent mismatch. Each comparable objective starts with two points. Inapplicable decisions stay outside that score. The report lists applicability disputes separately.
- Count false passes among predicted passes. For usable results, count how many of the reviewer's passes each method matched or missed. A failed assessment supplies no objective decisions.
- Count false absence claims per reviewed assessment. Count source matches among proposed quotes, and unsupported findings among assessments with citations.
- Read the payroll table in order. Compare each method with the reviewer at each stage. Check when the conclusion about a privilege changes. A missing result appears as `unavailable`. The separate claim rating comes from the blinded review.
- Compare maturity exactly and within one level. Signed error is the model level minus the reviewer level. Positive values mean overstatement. Compare objective agreement for reported confidence below 0.6, from 0.6 to below 0.9, and from 0.9 upward.
- Report the written feedback bands, changes on repeated cases, elapsed time and cost from recorded usage. Review flagged cases before interpreting averages.

## Document classification

The following checks evaluate artifact selection only.

### Two-case automated check

| Metric        | Current                           |
| ------------- | --------------------------------- |
| Fixture file  | `fixtures/classifier-mapping.csv` |
| Rows          | 2                                 |
| Exact matches | 2                                 |
| Wrong picks   | 0                                 |
| No prediction | 0                                 |
| Accuracy      | 100.0%                            |
| CI floor      | 100.0%                            |

Last verified locally on 2026-06-26 with:

```sh
EVAL_CATALOG_SOURCE=fixture EVAL_ACCURACY_FLOOR=1 pnpm eval:artifact-classifier
```

CI runs the same command on pull requests and pushes to `main`. The build fails
if accuracy drops below the floor.

### Catalog modes

The CI path uses `EVAL_CATALOG_SOURCE=fixture`, which builds the catalog from
the expected artifact labels in `fixtures/classifier-mapping.csv`. This keeps CI
hermetic: it does not need live Supabase data or AI provider credentials for the
current deterministic fixture set.

For broader local evaluation against the live SCF evidence request catalog, run:

```sh
pnpm eval:artifact-classifier
```

That default mode loads the artifact catalog from Supabase and is useful when
the fixture set expands beyond deterministic classifier rules.

### GitLab public handbook

`fixtures/gitlab-handbook-mapping.csv` is a 45-row real-world benchmark built
2026-07-08 from GitLab's public handbook (see `fixtures/README.md` for
provenance). This separate command uses the live Supabase catalog and can incur provider costs.

```sh
pnpm eval:artifact-classifier ./fixtures/gitlab-handbook-mapping.csv
```

| Metric        | 2026-07-08 baseline |
| ------------- | ------------------- |
| Rows          | 45                  |
| Exact matches | 28                  |
| Wrong picks   | 15                  |
| No prediction | 2                   |
| Accuracy      | 62.2%               |
| Floor         | 45% (default)       |

An earlier same-day run scored 60.0% (27/45) — expect run-to-run variance of
a few rows from model nondeterminism. The earlier private set's baseline was
~52%. Misses are dominated by judgment-call disagreements (e.g.
`Authenticator Types` vs `System Authenticator Types`); roughly a third of
misses match the documented alternative label in the row's `notes`.
