# Architecture

## Overview

```
Browser (Next.js 15, React 19)
    │  fetch + Bearer token, JSON
    ▼
REST API (NestJS 11)                      ← /api, documented at /api/docs
    │  Guards → Pipes (validation) → Controllers → Services → Prisma
    ▼
PostgreSQL 14+  (Prisma migrations, seed)

Backend → OpenAI API (optional, server-side only)
```

The backend is a **modular monolith**. Each feature is a Nest module with a controller, a service and DTOs. Modules share the database through `PrismaService`, and cross-module calls go through exported services, such as `AutomationService`.

## Request pipeline

1. **`JwtAuthGuard`** (global) verifies the bearer token, then reloads the user. This blocks deactivated accounts on the next request.
2. **`RolesGuard`** (global) checks `@Roles(...)` metadata where a route declares it.
3. **`ValidationPipe`** (global) with `whitelist` and `forbidNonWhitelisted` rejects unknown fields and coerces types.
4. **Controller** maps HTTP to a service call. It does no business logic.
5. **Service** applies ownership scope (`ownerScope`, `assigneeScope`), business rules and transactions.
6. **`AllExceptionsFilter`** turns every error into the standard JSON body. Prisma errors map to 404, 409 or 400.

## Business rules and where they live

| Rule | Location | Tested by |
|---|---|---|
| Lead score and its factors | `leads/lead-scoring.ts` (pure) | `lead-scoring.spec.ts` |
| Deal stage changes, closed-deal reopening | `deals/deal-stage.rules.ts` (pure) | `deal-stage.rules.spec.ts` |
| Qualified-lead automation, once per lead | `automation/automation.service.ts` | `automation.service.spec.ts`, e2e |
| Dashboard date range | `dashboard/dashboard.service.ts` | `dashboard.service.spec.ts` |
| AI output validation and fallbacks | `ai/ai.service.ts` | `ai.service.spec.ts`, e2e |
| Ownership and 404-not-403 | `common/auth/ownership.ts` and each service | e2e |

Pure functions carry the rules that are easiest to get wrong, so they can be unit tested without a database.

## AI service

- `AiProvider` is an interface. `OpenAiProvider` is the production implementation. Tests inject a stub through the `AI_PROVIDER` token.
- The prompt builder (`ai-context.ts`) minimises personal data and truncates free text.
- Provider failures are mapped to `AiProviderError` kinds (`timeout`, `provider`, `invalid`), then to HTTP 504 or 502.
- With no key configured, the service returns deterministic output labelled as a fallback. The rest of the application is unaffected.

## Frontend

- **App Router** with a route group `(app)` for signed-in pages. Its layout redirects anonymous visitors to `/login`.
- **`lib/api.ts`** is the only place that calls `fetch`. It adds the token, parses errors, and clears the session on 401.
- **`lib/auth.tsx`** restores the session on load by calling `/auth/me`.
- **`lib/use-async.ts`** runs a loader when its dependencies change, and exposes `reload` after mutations.
- Pages are client components because they depend on the token and interactive state. Shared UI is in `components/ui.tsx`.

## Data design decisions

- **Archive, don't delete,** for leads and deals, so pipeline history survives.
- **Stage history** is a separate table written in the same transaction as the stage change.
- **Money** is `DECIMAL(14,2)`. The API returns it as a string, and the UI formats it.
- **Automation idempotency** uses a unique key written in the same transaction as the side effects. This is more reliable than an in-memory check, and it works across processes.

## Security

- Passwords are hashed with bcrypt at cost 12. Login always runs a hash comparison, so response time does not reveal which emails exist.
- JWTs are signed with `JWT_SECRET`, and the server refuses to start without a secret of at least 32 characters.
- Secrets live in environment variables. The AI key is used only on the server.
- Inaccessible records return 404, so the API does not reveal other users' IDs.
- Error responses never include stack traces or provider error bodies.
- Known gaps: no login rate limiting, tokens are stored in `localStorage`, and there is no refresh flow. See the README for the production recommendations.

## Scaling notes

The design suits one team. To grow it:

- Add pagination cursors if lists become very large.
- Move the automation to a queue worker if rules multiply. The unique-key idempotency still applies.
- Replace the stage-history write with an event log if analytics needs grow.
