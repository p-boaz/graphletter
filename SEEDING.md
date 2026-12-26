# Seeding graphletter

This guide covers both local development and provisioning a hosted Supabase
project.

## Prerequisites

- Node 24, pnpm
- Supabase CLI
- Local development: Docker via Colima
- Hosted deployment: a Supabase project and its API keys

## Local development

Graphletter uses one hosted Supabase project for production. Development,
destructive migration testing, and seed rehearsals run against local Supabase.
Do not create a persistent hosted sandbox.

Install the local runtime once:

```bash
brew install colima docker docker-compose supabase
colima start --vm-type vz --arch aarch64 --runtime docker --cpu 4 --memory 4 --disk 30
pnpm install --frozen-lockfile
```

Start the stack and load a clean database:

```bash
supabase start --exclude vector
supabase db reset --local
set -a
source .env.supabase.local
set +a
pnpm seed
pnpm seed:verify
```

`.env.supabase.local` is gitignored and points the app and seed scripts at
`http://127.0.0.1:54321`. Generate its Supabase values from
`supabase status -o env`; keep AI provider keys in the same file when local
assessment routes need them.

Run the app in the same shell after sourcing the file:

```bash
pnpm dev
```

Stop the runtime when it is not needed:

```bash
supabase stop
colima stop
```

## Hosted environment

Create `.env.local` (already in `.gitignore`):

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role key>
# Direct Postgres URI — only needed for `pnpm seed:reset`.
# Settings → Database → Connection string → URI (port 5432 / session pooler).
DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
```

## Hosted one-shot bring-up

```bash
pnpm install
pnpm dlx supabase link --project-ref <your-project-ref>
pnpm dlx supabase db push   # applies every migration in supabase/migrations/
pnpm seed                   # writes controls + risks/threats/maturity/ERL/AO/CEM
pnpm seed:verify            # asserts every table's row count is within ±1 %
```

Use a fresh database for initial setup. The seed scripts delete and replace reference rows. Existing assessments, evidence and gap records can block those deletes.

## Upgrading the SCF edition

The website shows the edition Graphletter has imported. A new upstream release does not change the catalog. The SCF supplies the cross-framework mappings. An update can change the meaning of a finding, even when the document has stayed the same.

1. Record the upstream workbook, version, checksum and sheet names in [the provenance file](data/PROVENANCE.json). Run `pnpm extract:scf` and `pnpm verify:scf-extraction`. Inspect the changes to controls, objectives and maturity criteria.
2. Run `pnpm manifest:generate`. Review new, removed and renamed columns against the workbook. Record reviewed changes in [the overrides](data/framework-manifest.overrides.json), then regenerate and run `pnpm manifest:check`. Only expose frameworks approved for display.
3. Rehearse in a fresh local database. Run `pnpm seed`. Check representative identifiers and mappings against the workbook, including renamed frameworks. Inspect count changes before accepting a new baseline with `pnpm seed:snapshot`. Run `pnpm seed:verify` and the framework tests. The [catalog statistics](lib/scf/catalog-stats.ts) use this snapshot.
4. Before a hosted change, identify every dependent table and test backup and restore. **Stop if a reset would delete records you must preserve.** Use a separate data migration that preserves those records and their original assessment context. Keep the old catalog available until you can verify the change.
5. After importing, refresh the crosswalk with `SELECT refresh_framework_crosswalk();` in the destination database. Check the edition, supported count and sample mappings through the application. Explain changed coverage and identify any earlier findings that need review.

### Resetting a disposable database

`pnpm seed:reset --dry-run` prints the target and plan. Confirm that the database URL and Supabase project identify the same disposable database. `pnpm seed:reset` asks for the hostname, executes [the wipe script](scripts/wipe-scf-data.sql), seeds and verifies the counts. The wipe uses cascading truncation. **It can erase evidence and assessments.** A failed seed does not undo that wipe.

## What's inside

| Script                       | What it does                                                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `pnpm seed`                  | Orchestrator. Runs core SCF write + legacy importer + 3 new seeders.                                                  |
| `pnpm seed:reset`            | Wipe, reseed and verify a disposable database. Requires `DATABASE_URL`.                                               |
| `pnpm seed:verify`           | Asserts every table is within ±1 % of `data/seed/expected_row_counts.json`.                                           |
| `pnpm seed:snapshot`         | One-shot. Captures the current row counts to the snapshot JSON. Only used when re-baselining (e.g. SCF version bump). |
| `pnpm verify:scf-extraction` | Asserts every CSV matches a fresh extraction from the vendored XLSX (license posture check).                          |

## Safety

- `seed-all` refuses to run if `NEXT_PUBLIC_SUPABASE_URL` points at production (gbnxwsntyzyrpwmjaaqa)
  unless `ALLOW_PROD_SEED=1` is set. Only `pnpm seed:reset` sets that flag, and only after the
  operator confirms the target or supplies `--yes`.
- The service-role key is read from env only; it is NEVER committed.
- A reset clears every table reached by the cascading wipe, including dependent customer records. Review the plan before any reset.

## Troubleshooting

- **"Missing NEXT_PUBLIC_SUPABASE_URL"** — set the env or source the right `.env*` file.
- **`pnpm seed:verify` reports mismatches** — check the edition, migrations, seed logs and snapshot in the local rehearsal before changing any rows.
- **Local ports refuse connections after Colima starts** — run `colima stop`, then repeat the
  `colima start` command above. Colima recreates its host port forwarders on startup.
- **Vector cannot mount the Docker socket under Colima** — start with `--exclude vector`. Local
  database, Auth, REST, Storage, Studio, and application testing do not require it.
- **"refusing to run against the production graphletter Supabase project"** — you pointed at prod
  by accident. Switch to your local environment file and check the target before continuing.
- **`pnpm seed:reset` says "stdin is not a TTY"** — use an interactive terminal to confirm the disposable target.
