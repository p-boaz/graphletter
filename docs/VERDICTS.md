# Read an assessment

Start with the claim you need to check. A rule requiring quarterly access reviews establishes a policy. To determine whether the rule was followed, inspect the accounts in scope, dated decisions and evidence of follow-up. The [payroll example](ACCESS-REVIEW.md) shows how the conclusion changes as records arrive.

## Individual objectives

An SCF control can have several assessment objectives. Read the explanation for each one before using the overall result.

| Result           | What the finding means                                                          | What to check                                                                  |
| ---------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `pass`           | The model found sufficient support for this objective in the supplied evidence. | Does the cited text establish the claim for the right scope and period?        |
| `partial`        | The evidence supports part of the objective.                                    | Which element is missing, and what record would answer it?                     |
| `fail`           | The current evidence should demonstrate the objective but does not.             | Check for overlooked passages and missing records before changing the control. |
| `not_applicable` | This class of evidence cannot establish the objective.                          | Confirm that the objective belongs outside this document’s scope.              |

The [result types](../lib/ai/assess-evidence/types.ts) include the objective identifier, result, confidence, reasoning and evidence quotes. A quote has `text`, `start`, `end` and a description of what it `supports`. In the current assessment contract, the [verifier](../lib/ai/assess-evidence/contract.ts) checks the exact source slice. It can relocate a quote after normalizing whitespace. The returned text is the original slice.

Under the current contract, the [quality check](../lib/ai/assessment-quality.ts) requires one answer per objective, a minimum average confidence, and a verified passage for every pass and partial. A matching passage can still support the wrong inference. The check cannot prove a claim of absence or validate a maturity rationale. The public sample cannot run if the operator disables source verification.

If the public sample cannot pass its checks, Graphletter withholds the verdict. The review view shows the control objectives and any matched text. It highlights missing answers or quotes. A missing quote means you need to inspect the document. It does not prove the underlying evidence is absent.

## Overall result

The [summary function](../lib/assessments/summary.ts) excludes `not_applicable` from the pass count and denominator.

| Applicable objectives                             | Overall result   |
| ------------------------------------------------- | ---------------- |
| None                                              | `not_applicable` |
| All pass                                          | `pass`           |
| At least one passes and at least one does not     | `partial`        |
| None pass, including when every result is partial | `fail`           |

For example, one pass, one fail and one inapplicable objective give **1 of 2** and `partial`. The pass percentage describes the applicable objectives in this assessment. It cannot tell you what percentage of a regulation you comply with.

## Confidence, maturity and scope

- Confidence is the model’s self-report from 0 to 1. A fresh assessment averages all returned objective confidences, including inapplicable objectives. A reused summary can show a score derived from its stored confidence band. A high value gives no measured probability of correctness.
- A separate model call can suggest a maturity level, rationale and next actions where the control has maturity criteria. Check them against the actual benchmarks. A target gap requires a configured target.
- The signed-in workflow can reuse older results or provide a basic assessment for a control without objectives. Those outputs can lack objective-level quotes. Check the evidence version, date and scope before relying on earlier findings.
- The [assessment input](../lib/ai/assess-evidence/utils.ts) has a configurable text limit. Check extraction, omitted pages and relevant images before accepting any claim that something is missing.

See the [assessment rubric](ASSESSMENT-RUBRIC.md) for how to challenge findings and [evaluation record](EVAL.md) for what has been measured.
