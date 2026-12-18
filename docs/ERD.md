# Entity-Relationship Diagram

The source of truth is `backend/prisma/schema.prisma`. The initial migration is `backend/prisma/migrations/20260101000000_init/migration.sql`.

```mermaid
erDiagram
    User ||--o{ Lead : "owns (ownerId)"
    User ||--o{ Deal : "owns (ownerId)"
    User ||--o{ Task : "is assigned (assigneeId)"
    User ||--o{ Activity : "authors (authorId)"
    User ||--o{ Notification : "receives (userId)"

    Company ||--o{ Contact : "employs"
    Company ||--o{ Lead : "is linked to"
    Company ||--o{ Deal : "is linked to"

    Contact ||--o{ Lead : "is linked to"
    Contact ||--o{ Deal : "is linked to"
    Contact ||--o{ Task : "is linked to"
    Contact ||--o{ Activity : "is linked to"

    Lead ||--o{ Deal : "generates (leadId)"
    Lead ||--o{ Task : "has follow-ups"
    Lead ||--o{ Activity : "has interactions"

    Deal ||--o{ DealStageHistory : "records stage changes"
    Deal ||--o{ Task : "has follow-ups"
    Deal ||--o{ Activity : "has interactions"

    User {
        string id PK
        string email UK
        string name
        string passwordHash
        enum role "ADMIN | SALES_REP"
        bool isActive
    }
    Company {
        string id PK
        string name
        string website
        string industry
    }
    Contact {
        string id PK
        string name
        string email
        string phone
        string companyId FK
    }
    Lead {
        string id PK
        string name
        string email
        enum status "NEW | CONTACTED | QUALIFIED | CONVERTED | LOST"
        enum priority "LOW | MEDIUM | HIGH"
        enum source "WEBSITE | REFERRAL | SOCIAL_MEDIA | OTHER"
        string ownerId FK
        string companyId FK
        string contactId FK
        datetime archivedAt
    }
    Deal {
        string id PK
        string title
        decimal value
        enum stage "NEW_OPPORTUNITY | IN_DISCUSSION | PROPOSAL | NEGOTIATION | WON | LOST"
        datetime expectedCloseDate
        datetime closedAt
        string leadId FK
        string ownerId FK
        string companyId FK
        string contactId FK
        datetime archivedAt
    }
    DealStageHistory {
        string id PK
        string dealId FK
        enum fromStage
        enum toStage
        string changedById
        datetime changedAt
    }
    Task {
        string id PK
        string title
        datetime dueDate
        enum status "PENDING | COMPLETED | CANCELLED"
        string assigneeId FK
        string leadId FK
        string dealId FK
        string contactId FK
    }
    Activity {
        string id PK
        enum type "NOTE | CALL | EMAIL | MEETING"
        string body
        string leadId FK
        string dealId FK
        string contactId FK
        string authorId FK
    }
    Notification {
        string id PK
        string userId FK
        string title
        string message
        bool isRead
    }
    AutomationEvent {
        string id PK
        string key UK "rule:entityId"
        string rule
    }
```

`AutomationEvent` has no relations. It is a ledger whose unique key prevents an automation from running twice for the same event.

## Integrity rules enforced by the database

- **Foreign keys** on every relationship. A deal cannot point at a missing lead, and the database returns a clear error when it is asked to.
- **Delete behaviour:** users and leads with dependent records are `RESTRICT`. Tasks and activities cascade from their lead or deal. Contact and company links are `SET NULL`. Leads and deals are normally archived, which keeps history.
- **Unique constraints:** `User.email` and `AutomationEvent.key`.
- **Indexes** on the fields used in filters and sorts: lead status, source, owner and archive state; deal stage, owner and close date; task assignee and status, and due date; activity timeline per lead or deal.
- **Decimals:** money is stored as `DECIMAL(14,2)`, not floating point.
- **Timestamps:** `createdAt` and `updatedAt` on every business table. `closedAt` is set when a deal is won or lost.
