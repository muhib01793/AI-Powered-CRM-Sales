# API Overview

Base path: `/api`. Every route except `POST /auth/login` requires `Authorization: Bearer <token>`. The full schema, with request and response examples, is at `/api/docs` when the server is running.

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/auth/login` | public | Exchange email and password for a token |
| GET | `/auth/me` | any signed-in user | Current user |
| GET | `/users` | admin | List users, with search and filters |
| POST | `/users` | admin | Create a sales user or admin |
| PATCH | `/users/:id` | admin | Rename, change role, reset password, activate or deactivate |
| GET | `/leads` | owner scope | Paginated list: `q`, `status`, `source`, `ownerId`, `archived`, `sortBy`, `sortOrder` |
| POST | `/leads` | any | Create a lead. `ownerId` is admin only. |
| GET | `/leads/:id` | owner scope | Lead with deals, pending tasks and recent activities |
| PATCH | `/leads/:id` | owner scope | Update. Setting Qualified triggers the automation. `ownerId` is admin only. |
| POST | `/leads/:id/archive` | owner scope | Archive a lead |
| POST | `/leads/:id/restore` | owner scope | Restore an archived lead |
| GET | `/leads/:id/score` | owner scope | Explainable score, likelihood and factors |
| GET | `/contacts` | any | Paginated list with `q` and `companyId` |
| POST | `/contacts` | any | Create a contact |
| GET | `/contacts/:id` | any | Contact with linked leads and deals |
| PATCH | `/contacts/:id` | any | Update a contact |
| GET | `/companies` | any | Paginated list with `q` |
| POST | `/companies` | any | Create a company |
| GET | `/companies/:id` | any | Company with contacts, leads and deals |
| PATCH | `/companies/:id` | any | Update a company |
| GET | `/deals` | owner scope | Paginated list: `q`, `stage`, `leadId`, `ownerId` |
| POST | `/deals` | owner of the lead | Create a deal linked to a lead |
| GET | `/deals/:id` | owner scope | Deal with stage history and activities |
| PATCH | `/deals/:id` | owner scope | Update title, value, close date, company or contact |
| PATCH | `/deals/:id/stage` | owner scope | Change stage. Writes a history row. Reopening a closed deal is admin only. |
| POST | `/deals/:id/archive` | owner scope | Archive a deal |
| GET | `/tasks` | assignee scope | `view` = `all`, `upcoming` or `overdue`; plus `status` |
| POST | `/tasks` | any | Create a task. Reps may assign only to themselves. |
| PATCH | `/tasks/:id` | assignee or admin | Update, complete or cancel |
| GET | `/activities` | owner scope | Activity timeline for `leadId` or `dealId` |
| POST | `/activities` | owner scope | Log a note, call, email or meeting |
| GET | `/notifications` | self | Notifications, optionally `unreadOnly=true` |
| PATCH | `/notifications/:id/read` | self | Mark one notification as read |
| POST | `/notifications/read-all` | self | Mark all as read |
| GET | `/dashboard/summary` | scope-aware | Metrics for `from` and `to` (default: last 30 days) |
| GET | `/ai/status` | any | Whether an AI provider is configured |
| POST | `/ai/leads/:id/summary` | owner scope | Generate a summary. Call again to regenerate. |
| POST | `/ai/leads/:id/email-draft` | owner scope | Draft an email. Nothing is sent. |

## Error shape

Every error uses the same JSON body:

```json
{
  "statusCode": 404,
  "error": "Not Found",
  "message": "Lead not found",
  "timestamp": "2026-12-18T09:00:00.000Z",
  "path": "/api/leads/abc"
}
```

Validation failures return 400 with `message` as an array of field messages. Stack traces are logged on the server and never returned.

## Pagination

List endpoints accept `page` (default 1), `pageSize` (default 20, maximum 100) and `sortBy` from a whitelist. They return:

```json
{ "data": [], "meta": { "total": 0, "page": 1, "pageSize": 20, "totalPages": 1 } }
```
