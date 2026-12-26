# Contributing to Graphletter

## Start with evidence

You can contribute without configuring a database or paying for model calls. Try the [local payroll review](docs/ACCESS-REVIEW.md) and explain a case that the current check misses. For example, a person might retain the same privilege through a second role. Describe how to identify both access paths in an export.

For an assessment disagreement, include the control and objective, the smallest public or synthetic example, the decision you expect and the passage that supports it. For a claim of missing evidence, point to the passage the assessment overlooked. Explain what additional record would change the conclusion.

Keep actual exports, customer documents, local worksheets, credentials and private ticket details out of issues and commits. See the [review rubric](docs/ASSESSMENT-RUBRIC.md) for the distinction between a quote match and a supported conclusion.

Run the local checks for these examples with

```sh
node --import tsx --test lib/access-review.test.ts tests/assessment-eval.test.ts
```

The tests use synthetic records and simulated model replies. A paid evaluation is a separate, explicit step.

## How to contribute

1. **Open an issue first** for anything beyond a typo. Describe what you want to change and why; we'll align on scope before code.
2. Fork the repo, create a topic branch from `main`.
3. Make your change. Keep PRs focused — one concern per PR.
4. Run the local checks:
   ```sh
   pnpm typecheck && pnpm lint && pnpm test:scf
   ```
   All must pass.
5. Open a pull request that references the issue.

## Code conventions

- TypeScript strict — no `as any` without a justifying comment on the same line.
- Use `createLogger` from `@/lib/logger`, not `console.log`, inside `app/api/` and `lib/`. For request-scoped API logging, use `createRequestLogger` from `@/lib/observability/logger`.
- Conventional Commits format for commit messages (`feat:`, `fix:`, `chore:`, `refactor:`, `docs:`, `test:`).

## Scope

Graphletter is primarily authored and maintained by one person. Response times may vary. The bar for changes to the AI assessment pipeline is high — correctness matters more than velocity. Small UI fixes, typos, and documentation improvements are welcome and will be reviewed promptly.

## Code of conduct

See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Security

If you find a security vulnerability, please **do not file a public issue**. Email the maintainer directly at `security@graphletter.com` with the details. We'll respond within a reasonable window and credit you in the fix unless you prefer otherwise.
