# AI-CRM: AI-Powered CRM & Sales Management

A full-stack CRM for a small sales team. It covers the path from capturing a lead to tracking a deal and recording follow-up work, with role-based access, dashboard metrics, AI-assisted summaries and email drafts, and one rule-based automation.

| Layer    | Technology                                                                 |
|----------|----------------------------------------------------------------------------|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS 3                           |
| Backend  | NestJS 11, TypeScript, class-validator, JWT, bcrypt, Swagger/OpenAPI       |
| Database | PostgreSQL 14+, Prisma 6 ORM, versioned migrations, seed data              |
| AI       | OpenAI Chat Completions via the backend (optional; fallback when no key)   |
| Testing  | Jest: unit tests for business rules, HTTP tests for the full API pipeline  |

Both apps run locally. Docker is optional and only starts PostgreSQL.

---

## Contents

1. [Requirement coverage](#requirement-coverage)
2. [Repository structure](#repository-structure)
3. [Prerequisites](#prerequisites)
4. [Quick start (Windows PowerShell)](#quick-start-windows-powershell)
5. [Quick start (macOS / Linux)](#quick-start-macos--linux)
6. [Environment variables](#environment-variables)
7. [Database: migrations, seed and ERD](#database-migrations-seed-and-erd)
8. [Roles and access rules](#roles-and-access-rules)
9. [AI features](#ai-features)
10. [Automation rule](#automation-rule)
11. [API documentation](#api-documentation)
12. [Testing](#testing)
13. [Demo walkthrough](#demo-walkthrough)
14. [Troubleshooting](#troubleshooting)
15. [Verification status and known limits](#verification-status-and-known-limits)
16. [Documentation index](#documentation-index)

---

## Requirement coverage

| Requirement (intern brief / project request) | Where it lives |
|---|---|
| Leads: create, view, update, archive, search, filters, server-side pagination, detail with activities and deals | `backend/src/leads`, `frontend/src/app/(app)/leads` |
| Contacts and companies, linked to each other and to leads and deals | `backend/src/contacts`, `backend/src/companies` |
| Deals with pipeline stages, stage history, value, expected close date | `backend/src/deals` (stage rules in `deal-stage.rules.ts`) |
| Follow-up tasks: pending, completed, cancelled; upcoming and overdue views | `backend/src/tasks` |
| Activity notes against a lead or deal | `backend/src/activities` |
| Dashboard metrics computed from the database with a date range | `backend/src/dashboard` |
| Login/logout, seeded admin, hashed passwords, JWT sessions, admin user management | `backend/src/auth`, `backend/src/users` |
| Role and record-ownership checks enforced on the backend | `backend/src/common/auth/ownership.ts` |
| AI lead summary and AI email draft; no automatic sending; provider called from the backend | `backend/src/ai`, lead detail page |
| One rule-based automation with duplicate prevention | `backend/src/automation` |
| Explainable lead score and conversion likelihood | `backend/src/leads/lead-scoring.ts` |
| Swagger/OpenAPI documentation | `/api/docs` when the API is running |
| Validation, consistent error shape, no stack traces to clients | `backend/src/common/filters`, `backend/src/app.setup.ts` |
| Notifications (in-app) | `backend/src/notifications`, created by the automation |
| Migrations, seed data, ERD | `backend/prisma`, `docs/ERD.md` |
| Unit and API tests, including role checks, automation idempotency and AI failure handling | `backend/src/**/*.spec.ts`, `backend/test` |

**Not included:** public sign-up, Kanban board, CSV import/export, charts from a charting library (the dashboard uses CSS bars), smart lead recommendations, Docker-based deployment. These are optional or out of scope in the brief, or noted as limits below.

---

## Repository structure

```
AI-CRM-Professional/
├── backend/                 NestJS 11 REST API
│   ├── prisma/              schema.prisma, migrations/, seed.ts
│   ├── src/                 modules: auth, users, leads, contacts, companies,
│   │                        deals, tasks, activities, dashboard, ai,
│   │                        automation, notifications, common (guards, filters, utils)
│   ├── test/                HTTP tests, in-memory Prisma fake, jest-e2e config
│   └── .env.example
├── frontend/                Next.js 15 app (App Router)
│   ├── src/app/             pages: login, dashboard, leads, contacts, companies, deals, tasks, users
│   ├── src/components/      shared UI and forms
│   ├── src/lib/             API client, auth context, types, formatters
│   └── .env.example
├── docs/                    ARCHITECTURE.md, ERD.md, API.md, GIT_WORKFLOW.md
├── scripts/                 setup.ps1 (Windows), setup.sh (macOS/Linux)
├── docker-compose.yml       optional PostgreSQL container
├── package.json             root convenience scripts
└── README.md
```

---

## Prerequisites

- **Node.js 20.9 or newer** (22 LTS recommended) and npm.
- **PostgreSQL 14 or newer.** Install it locally, or run `docker compose up -d` with Docker Desktop.
- An internet connection on first install, so Prisma can download its engine binaries.
- Optional: an OpenAI API key for real AI output.

---

## Quick start (Windows PowerShell)

Run these from the repository root.

```powershell
# 1. Create env files and install dependencies
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1

# 2. (Optional) start PostgreSQL in Docker. Put POSTGRES_PASSWORD=... in a root .env first.
docker compose up -d

# 3. Edit backend\.env: set DATABASE_URL and a JWT_SECRET of at least 32 characters.
#    Generate one with:
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# 4. Create tables and demo data
npm --prefix backend run prisma:deploy
npm --prefix backend run prisma:seed

# 5. Start the API (terminal 1) and the web app (terminal 2)
npm --prefix backend run start:dev
npm --prefix frontend run dev
```

Open http://localhost:3000 and sign in as `admin@example.com` with the password from `SEED_ADMIN_PASSWORD` (default `ChangeMe123!`). Change it before sharing the environment.

## Quick start (macOS / Linux)

```bash
bash scripts/setup.sh
docker compose up -d                       # optional
# edit backend/.env (DATABASE_URL, JWT_SECRET)
npm --prefix backend run prisma:deploy
npm --prefix backend run prisma:seed
npm --prefix backend run start:dev         # terminal 1
npm --prefix frontend run dev              # terminal 2
```

---

## Environment variables

**backend/.env** (see `backend/.env.example`)

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string used by Prisma |
| `JWT_SECRET` | yes | Signing key, at least 32 characters. The server refuses to start without it. |
| `JWT_EXPIRES_IN` | no | Token lifetime, default `8h` |
| `PORT` | no | API port, default `4000` |
| `FRONTEND_URL` | no | Allowed CORS origin, default `http://localhost:3000` |
| `SEED_ADMIN_PASSWORD`, `SEED_REP_PASSWORD` | seed only | Passwords for demo accounts |
| `OPENAI_API_KEY` | no | Enables live AI. Without it the app uses labelled fallback output. |
| `OPENAI_MODEL` | no | Default `gpt-4o-mini` |
| `AI_TIMEOUT_MS` | no | Provider timeout, default `15000` |

**frontend/.env.local** (see `frontend/.env.example`)

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend base URL including `/api`, default `http://localhost:4000/api` |
| `NEXT_PUBLIC_CURRENCY` | Currency code for money values, default `USD` |
| `NEXT_PUBLIC_SHOW_DEMO_HINT` | `true` shows demo credentials on the login page. Local use only. |

Never commit `.env` files. The `.gitignore` excludes them, and only the `.env.example` files are tracked.

---

## Database: migrations, seed and ERD

- **Schema:** `backend/prisma/schema.prisma`. The ERD and table descriptions are in [`docs/ERD.md`](docs/ERD.md).
- **Migrations:** `backend/prisma/migrations/`. Apply them with `npm --prefix backend run prisma:deploy`. To add a migration after changing the schema, run `npx prisma migrate dev --name <change>` in `backend/`.
- **Seed:** `npm --prefix backend run prisma:seed` creates an admin, two sales reps, three companies, three contacts, six leads, three deals with stage history, activities and tasks. It is idempotent and exits early if leads already exist. All names and emails are synthetic.
- **Prisma client:** `npm install` in `backend/` generates the client automatically. Run `npx prisma generate` after pulling schema changes.

---

## Roles and access rules

| Capability | Admin | Sales rep |
|---|---|---|
| Leads, deals, tasks | All records | Only records they own (leads, deals) or are assigned (tasks) |
| Assign a lead to another user | Yes | No (403) |
| Reopen a Won or Lost deal | Yes | No (403) |
| Companies, contacts | Read and write | Read and write |
| Dashboard | Team-wide, with a per-rep table | Personal summary |
| User management | Yes | No (403) |

Ownership is enforced in the service layer. A rep who requests another rep's record receives **404**, not 403, so the API does not reveal which IDs exist. Deactivating a user revokes access on the next request, because the guard reloads the account from the database on every call.

---

## AI features

Two AI actions are available on each lead page. Both are **suggestions only**. They never change CRM records or send email.

- **Summary:** built from the lead's name, company, status, notes, recent interactions, open deals and pending tasks. The prompt tells the model not to invent facts and to say when information is missing.
- **Email draft:** returns an editable subject and body. Missing details appear as `[bracketed placeholders]`. The user copies the text into their own email client.

**Data minimisation:** email addresses and phone numbers are not sent. The model is told only whether contact details exist. Long notes are truncated.

**Failure handling:** a provider timeout returns **504**. A provider error, empty response or malformed JSON returns **502**. Neither failure changes CRM data. Provider error bodies are not forwarded to the client.

**Without an API key:** the summary is built deterministically from stored fields and labelled "AI provider not configured". The email is a template with placeholders. The rest of the app works normally.

---

## Automation rule

**Rule:** when a lead's status changes to **Qualified**, the system creates one follow-up task for the lead's owner, due in two days, and one in-app notification.

**Duplicate prevention:** the rule inserts a row into `AutomationEvent` with a unique key `lead-qualified-follow-up:<leadId>`, in the same transaction as the task and notification. A second attempt fails on the unique index, the transaction rolls back, and nothing is duplicated. This also holds for concurrent requests, because PostgreSQL arbitrates the unique key. A lead that is moved back to Contacted and then re-qualified does not get a second task, because the event is identified by the lead.

Automation failures are logged. They do not undo the status change that triggered them.

---

## API documentation

With the API running, open **http://localhost:4000/api/docs** for the interactive Swagger UI. Click *Authorize* and paste the token from `POST /api/auth/login`. A summary table is in [`docs/API.md`](docs/API.md).

---

## Testing

```bash
cd backend
npm test              # unit tests: scoring, stage rules, automation, AI parsing, pagination, date ranges
npm run test:e2e      # HTTP tests: auth, validation, ownership, automation over HTTP, AI error mapping, Swagger
```

The HTTP tests run the real Nest pipeline (guards, pipes, exception filter) against an in-memory Prisma fake, so they need no database. They cover:

- wrong-password, missing-token and deactivated-account responses
- field validation and rejection of unknown fields
- a rep reading, editing or scoring another rep's lead (404)
- a rep reassigning a lead or creating one for someone else (403)
- one automation task, even after a lead is re-qualified
- AI timeout (504), invalid output (502), empty output (502) and no lead email sent to the provider
- access revoked immediately after deactivation

For the frontend, run `npm --prefix frontend run typecheck` and `npm --prefix frontend run build`. Browser tests were left as manual steps, as the brief allows.

---

## Demo walkthrough

1. Sign in as `alex@example.com` (a rep). Note the personal dashboard.
2. Open **Leads**, then **Maya Patel**. Review the score breakdown.
3. Click **Generate summary**, then **Regenerate**. Note the source label.
4. Draft an email with a purpose and tone. Edit the subject, then copy it.
5. Under **Deals**, add a deal. Go to **Deals** and move it through stages.
6. Log an activity, then add a follow-up task.
7. On a lead still in Contacted, set the status to **Qualified**. Note the new task and notification. Set it to Contacted and back to Qualified. No second task appears.
8. Sign out, then sign in as `admin@example.com`. Open **Dashboard** for team totals and the per-rep table. Open **Users** and deactivate a rep. Sign in as that rep to confirm access is refused.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `JWT_SECRET must be set to at least 32 characters` | Add a long random value to `backend/.env` and restart. |
| `PrismaClientInitializationError` or `Can't reach database server` | Check that PostgreSQL is running and that `DATABASE_URL` host, port, user and password match. |
| `@prisma/client did not initialize yet` | Run `npx prisma generate` in `backend/`. |
| Prisma engine download fails (proxy or firewall) | Allow `binaries.prisma.sh`, or set `PRISMA_ENGINES_MIRROR` to an internal mirror. |
| `The table public.Lead does not exist` | Run `npm --prefix backend run prisma:deploy`. |
| Seed says "skipped" | Demo data already exists. Reset with `npx prisma migrate reset` in `backend/` (this deletes all data). |
| Browser shows "Cannot reach the server" | Confirm the API is on port 4000 and `NEXT_PUBLIC_API_URL` matches. Restart `npm run dev` after editing `.env.local`. |
| CORS error in the browser | Set `FRONTEND_URL` in `backend/.env` to the exact web origin, then restart the API. |
| Port 3000 or 4000 already in use | Stop the other process, or change `PORT` and `NEXT_PUBLIC_API_URL`. |
| AI summary shows "Fallback" | Set `OPENAI_API_KEY` in `backend/.env` and restart the API. |
| AI returns 504 | Raise `AI_TIMEOUT_MS` or retry. |
| PowerShell blocks scripts | Run with `powershell -ExecutionPolicy Bypass -File scripts\setup.ps1`. |

---

## Verification status and known limits

What was checked while building this package:

- The backend type-checks, and `nest build` produces `dist/main.js`.
- The Prisma schema validates and the TypeScript client types generate.
- 38 unit tests and 23 HTTP tests pass. The HTTP tests use an in-memory Prisma fake, not PostgreSQL.
- The initial migration SQL applies without errors on PostgreSQL 16 and creates all ten tables.
- The frontend type-checks and `next build` completes, generating all 13 routes.
- The Swagger document generates and includes the core routes.

What was **not** checked, and should be checked on your machine:

- The app running end to end against a live database through Prisma. The build environment could not download Prisma's engine binaries, so the real Prisma query path was not exercised. Run `npm --prefix backend run prisma:deploy`, the seed, and the demo walkthrough.
- Clicking through the web UI in a browser.
- Live OpenAI calls. Only the failure paths and fallbacks were tested, against a stub provider.

Design limits to know about:

- Lead scoring is rule-based and explainable, not a trained model. "Conversion likelihood" is a band derived from the score.
- The dashboard charts are CSS bars, not a charting library.
- Session tokens are kept in `localStorage` for simplicity. Production should move to HttpOnly cookies, and should add rate limiting on login.
- There is no refresh-token flow. Tokens expire after `JWT_EXPIRES_IN`.
- Leads and deals are archived rather than hard-deleted, to keep history.

---

## Documentation index

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): layers, module boundaries, request flow and design decisions
- [`docs/ERD.md`](docs/ERD.md): entity-relationship diagram and table notes
- [`docs/API.md`](docs/API.md): endpoint summary
- [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md): branching, commits and pull requests
