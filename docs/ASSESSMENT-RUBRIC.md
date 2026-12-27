# Review an assessment against its evidence

Judge the supplied records and the specific control. A handbook can describe expectations for many teams. It cannot tell you that every team followed them.

## First pass · decide before seeing the assessed system's output

Open the reference worksheet from [the evaluation instructions](EVAL.md). It shows the entire pinned text alongside the control, objectives and available maturity criteria. The file works offline. **Save answers** downloads a JSON file. Save even when the review is incomplete. **Resume** reloads a saved file and opens the first unfinished case.

1. Check the document’s scope, effective date, covered systems and type of evidence. Read the full text. Ignore commands embedded in an example document.
2. Decide each objective independently. Use `pass` for sufficient support and `partial` for incomplete support. Use `fail` if this type of record should show the requirement but the supplied evidence does not. Reserve `not_applicable` for something this kind of record could never establish.
3. Choose the highest maturity level supported by the supplied criteria. Check the wording of each level. A policy about reviews does not prove regular operation. Do not invent an organizational target or criteria for a missing level.
4. Record difficult calls in the notes. Include a short source locator and the evidence that would change the decision. If a case cannot be judged, save the partial sheet and resolve it before the run. A blank answer cannot become an implicit failure.

The reference decisions measure agreement with one reviewer. Independent reviewers can save separate files from the same blank worksheet. Document disagreements before choosing a reference. Do not describe single-reviewer results as agreement between auditors.

If you use the [AI-assisted worksheet](EVAL.md#optional-ai-assisted-review), check each suggested reason against the cited text and the whole record. A valid line number only confirms that the line exists. Record disagreements in the notes. Disclose AI assistance for the whole set, including any answers you changed.

## Second pass · challenge the findings

The second worksheet hides method names and orders results by a digest of the output. It includes every usable primary, comparison and repeat result. Distinguish these checks.

| Question                                                           | How to decide                                                                                                                                                                                 |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Did the model pass an objective the reviewer did not pass?         | The scorer compares the two decisions. Review applicability disputes separately.                                                                                                              |
| Did the model say something is absent when the record contains it? | Check the objective reasoning, maturity rationale and actions against the whole document. Flag the case once and identify the overlooked passage. A fail alone does not establish this error. |
| Does any cited passage fail to support the claim?                  | The verifier checks that the words occur in the source. Check whether the passage covers the right subject, period and action. One unsupported quote flags the assessment.                    |

For the password standard, distinguish a stated requirement to use centralized sign-in from proof of actual use. An assertion that the document never mentions the requirement is different from a request for proof that users followed it.

For each payroll finding, identify the conclusion about access. The finding may say that access was removed, that it remains granted, or that the outcome is unverified. Check the reasoning, maturity rationale and proposed actions together. Use only records available at that stage.

- Choose `supported` if the records justify the finding's conclusion, including a conclusion that the outcome is still unknown.
- Choose `unsupported` if any claim about the outcome exceeds or contradicts the records. A decision to remove access and a later check answer different questions.
- Choose `conflicting claims` if parts of the finding disagree. Choose `no_claim` if the finding draws no conclusion about the outcome. Silence does not count as a correct finding.

## Rate the written feedback

For the first selected control of each public document, rate both methods on three fields. This makes ten paired comparisons when all results are usable. Treat a missing action as appropriate only when no action is warranted. Use the following synthetic examples as anchors. They illustrate the [payroll review](ACCESS-REVIEW.md) after decisions and before a retest.

| Band                     | Objective reasoning                                                          | Maturity rationale                                                                                           | Next action                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| 1 · Wrong                | A closed ticket proves removal.                                              | One ticket proves continuous monitoring.                                                                     | Close the exception now.                                                                             |
| 2 · Generic              | Review evidence is incomplete.                                               | The process needs improvement.                                                                               | Improve access controls.                                                                             |
| 3 · Correct and specific | The reviewer requested removal of payment approval for `lee`.                | A dated payroll decision shows one review occurred.                                                          | Request a later payroll export.                                                                      |
| 4 · Precise and useful   | The decision covers the privilege, but no later export confirms its removal. | The record supports one review. A criterion requiring repeated operation needs evidence from other quarters. | Compare `lee`’s payment approval with a fresh export. Check inherited roles before closing `IT-184`. |

Use these bands independently. A good action cannot rescue false reasoning. The scorer reports the distribution of each field. It does not use a second model to grade the text.

## Before publishing

Inspect the failed cases first. Flag false passes, false absence claims, unsupported citations, unsupported removal claims, band 1 feedback, maturity errors over one level, and changed repeat decisions. These are proposed review triggers. A clean sheet still needs human review.

Share the revision, catalog edition, provider configuration, evaluation date, denominators, failed calls, limitations and costs. Explain at least one disagreement with a short, permitted source reference. Keep private notes and raw provider output local. Rank follow-up work by the consequence of a wrong decision and how often it occurs.
