# Git Workflow

This project is designed for one repository per intern, so the workflow is simple and consistent.

## Branches

- `main` is always runnable. It holds completed, reviewed work.
- Create a feature branch for each piece of work: `feature/leads-crud`, `feature/deal-stage-history`, `fix/ownership-404`.
- Use `chore/` for tooling, `docs/` for documentation and `test/` for test-only changes.

## Commits

Use small, meaningful commits written in the imperative mood, with a short subject of 72 characters or fewer:

```
feat(leads): add server-side pagination and owner scope
fix(deals): keep closedAt when a closed deal changes stage
test(automation): cover duplicate qualification events
docs(readme): add Windows setup steps
```

Commit types: `feat`, `fix`, `test`, `docs`, `refactor`, `chore`. Every commit should leave the build and tests passing.

## Pull requests

1. Push your branch and open a pull request into `main`.
2. Fill in the description: what changed, why, how you tested it, and any migration or environment changes.
3. Confirm locally: `npm --prefix backend test`, `npm --prefix backend run test:e2e`, `npm --prefix backend run build`, `npm --prefix frontend run build`.
4. Request review. Merge with a squash or a merge commit, so the history stays readable.

## Rules

- Never commit `.env` files, API keys, passwords, or real customer data. Only `.env.example` files are tracked.
- Never commit `node_modules`, `dist`, `.next`, or generated Prisma output.
- Schema changes need a migration in the same commit as the schema change: `npx prisma migrate dev --name <change>`.
- You must be able to explain every line you submit, including code produced with AI assistance.
