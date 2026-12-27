# Graphletter

Graphletter helps compliance teams check what their evidence supports and what still needs review. Compare access records locally, or [host a workspace](docs/SELF_HOSTING.md) to assess documents against the [Secure Controls Framework (SCF)](https://securecontrolsframework.com/).

[Walk through a payroll review](https://www.graphletter.com/#access-review) · [Try a live document assessment](https://www.graphletter.com/try) · [Evaluation results and limits](docs/EVAL.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/p-boaz/graphletter/actions/workflows/ci.yml/badge.svg)](https://github.com/p-boaz/graphletter/actions/workflows/ci.yml)
[![Prod Smoke](https://github.com/p-boaz/graphletter/actions/workflows/prod-smoke.yml/badge.svg)](https://github.com/p-boaz/graphletter/actions/workflows/prod-smoke.yml)

## Did the requested access change actually happen?

A payroll reviewer asks to remove payment approval while keeping report access. The account still appears in the next export. Checking only the account name would miss the change.

Run the [synthetic example](public/samples/access-review/) with Node.js 24 and the pnpm version in [package.json](package.json). It requires no account, database or AI key.

```sh
git clone https://github.com/p-boaz/graphletter.git
cd graphletter
pnpm install --frozen-lockfile
pnpm review:access
```

Graphletter compares each account **and privilege** with the recorded decision and a later export. Remove the later export from a private copy and the removal stays open. Restore it and the report shows which privilege is absent. The [walkthrough](docs/ACCESS-REVIEW.md) includes both checks.

To use your own data, save a [permission export](public/samples/access-review/grants.csv) as `grants.csv` in a private directory outside the repository.

```sh
pnpm review:access --prepare /path/to/review
# Have the reviewer complete decisions.csv. Add a fresh retest.csv to check changes.
pnpm review:access /path/to/review
```

The command reports exceptions and leaves permissions unchanged. A reviewer must still check the export’s completeness, the authority of the approver and any inherited access. See [file formats, exit codes and JSON output](docs/ACCESS-REVIEW.md).

## What can a document establish?

The [public demo](https://www.graphletter.com/try) compares a sample document with individual control objectives. It checks quoted passages against the supplied text and shows its reasoning for review. A policy can establish the requirement for quarterly access reviews. To assess whether a review happened, ask for the population, dated decisions and follow-up records.

- [Read a finding](docs/VERDICTS.md). Check the source passage, the conclusion and the limits of the evidence separately.
- [Inspect the evaluation](docs/EVAL.md). Published classification scores measure document selection. Assessment quality still needs human reference decisions.
- [Review the mappings](SEEDING.md). The SCF supplies the links between controls and frameworks. A shared mapping alone cannot establish compliance with another standard.

Graphletter.com offers samples and a framework catalog. Hosted accounts and private uploads have closed. [Former account holders can request access or deletion privately](https://www.graphletter.com/privacy#former-accounts).

The local access check keeps files on your computer. A self-hosted workspace stores uploads and assessment results in your Supabase project. A configured AI provider can receive extracted text or images. Read the [self-hosting guide](docs/SELF_HOSTING.md) and [provider settings](docs/AI_PROVIDERS.md) before uploading sensitive material.

## Develop and contribute

A good first contribution is a small example where the current result would mislead a reviewer. Use synthetic records or a public document you can share. Include the expected decision and the evidence that changes it. See [CONTRIBUTING.md](CONTRIBUTING.md).

The application uses Next.js, React, TypeScript, Supabase and the Vercel AI SDK. [Set up the application](docs/SELF_HOSTING.md) to run `pnpm dev`. For local checks after installing dependencies, run

```sh
node --import tsx --test lib/access-review.test.ts tests/assessment-eval.test.ts
```

| Area                | Start here                                                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Local access review | [Comparison](lib/access-review.ts) and [command](scripts/review-access.ts)                                                    |
| Document assessment | [Control assessment](lib/ai/assess-evidence/evaluate-control.ts) and [quote verification](lib/ai/assess-evidence/contract.ts) |
| Assessment quality  | [Human review rubric](docs/ASSESSMENT-RUBRIC.md) and [evaluation code](scripts/assessment-quality/)                           |
| Framework catalog   | [Data sources](data/README.md) and [update procedure](SEEDING.md)                                                             |
| Application         | [Routes](app/), [components](components/) and [browser tests](playwright/tests/)                                              |

Report vulnerabilities privately using [SECURITY.md](SECURITY.md). See [dependency provenance](docs/DEPENDENCY_PROVENANCE.md) for the SheetJS distribution.

## License

Graphletter code is [MIT licensed](LICENSE), © 2026 Peter Boaz. The SCF workbook and upstream extracts have separate [attribution and license terms](data/README.md) under CC BY-ND 4.0. The evaluation downloads pinned public handbook documents locally. Their original terms apply.
