# Check an access review locally

A closed request to remove access is easy to mistake for evidence that access changed. Compare the original permissions with the reviewer’s decisions and a second export from the same system.

The check reads local comma-separated values (CSV) files. It does not start the website, call an AI provider, connect to a database or change permissions.

## Try a review

From the repository root with Node 24 and the version of pnpm in `package.json`, run

```sh
pnpm install --frozen-lockfile
pnpm review:access
```

The [synthetic payroll example](../public/samples/access-review/) covers one quarter. The reviewer keeps report access for `lee` and asks for payment approval to be removed. The later export still lists `lee`, but only with report access. Comparing accounts alone would miss that change.

Try the same review without the second export. The removal stays open and the command exits with code 1.

```sh
review_dir=$(mktemp -d)
cp public/samples/access-review/grants.csv public/samples/access-review/decisions.csv "$review_dir/"
pnpm review:access "$review_dir"
```

Add the later export and run the check again.

```sh
cp public/samples/access-review/retest.csv "$review_dir/"
pnpm review:access "$review_dir"
```

## Check your own files

Start with a private directory outside the checkout. Save the initial permission export there as `grants.csv`, with the columns below. If you need a blank decision sheet, run

```sh
pnpm review:access --prepare /path/to/private-directory
```

This writes a new `decisions.csv` with one row per permission. It refuses to replace an existing file. Run the check during the review to see outstanding decisions. Leave all five review fields blank for a pending grant. When you record a decision, fill in the review date, decision, reviewer, reason and any removal ticket. The check rejects incomplete entries.

Keep identifiers as text, especially leading zeros. The command refuses to generate spreadsheet cells starting with `=`, `+`, `-` or `@`. Use safe identifiers consistently across the files.

Replace names with stable identifiers where possible. Use one system, one scope and one review period per directory. Keep both exports complete, including unchanged grants. Use the same filters, source and identifier conventions for both.

| File                                                                | Required columns                                                       |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [grants.csv](../public/samples/access-review/grants.csv)            | `system,as_of,account,privilege`                                       |
| [decisions.csv](../public/samples/access-review/decisions.csv)      | `system,reviewed_on,account,privilege,decision,reviewer,reason,ticket` |
| [retest.csv](../public/samples/access-review/retest.csv) (optional) | `system,as_of,account,privilege`                                       |

- Supply UTF-8 CSV with a header. Use `YYYY-MM-DD` dates. Each snapshot has one date. Decisions must be on or after the first export. The retest must be on a later day than every decision.
- Use one row per account and privilege in each file. Matching is case-sensitive and ignores surrounding whitespace. Include resource or tenant identifiers in the privilege when needed to make it unique.
- Use `keep` or `remove`. Record a reviewer and reason for each decision. Supply a ticket for every removal. Leave the ticket field empty for approvals if appropriate.
- The [example policy](../public/samples/access-review/policy.txt) is background for a person. The command does not interpret it.

```sh
pnpm review:access /path/to/private-directory
pnpm --silent review:access /path/to/private-directory --json
```

The JSON includes account identifiers, reasons and reviewer names. Protect it like the input files.

| Exit | Meaning                                                                                                                                         |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Every original grant has a decision. No discrepancy requires follow-up in these files.                                                          |
| 1    | At least one decision is missing, a removal needs a retest, a removed privilege remains, a new grant appears, or an approved grant disappeared. |
| 2    | Invalid input. Check the file names, required columns, scope, dates and duplicate grants. Empty exports need manual verification.               |

An approved grant without a retest has a recorded decision only. A missing privilege in a later export supports removal **within that export’s scope**. Check source completeness, inherited permissions, reviewer authority and evidence of review across periods separately. A missing decision stays open even if the grant later disappears.

## How this relates to SCF IAC-17

For the Secure Controls Framework control on periodic review of privileges, the policy defines the frequency and the account types. The export identifies the population, the decisions record the review, and the later export helps check removals. A reviewer still determines whether the control operated as required. This command reports discrepancies, never a compliance score.
