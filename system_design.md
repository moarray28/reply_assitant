# System Design: CX Reply Assistant

## Purpose

Customer-support agents need to answer conversations consistently without losing control over the final response. This application provides a searchable support inbox, brand-scoped policy knowledge, and optional AI-generated drafts. Every draft remains editable and requires an explicit agent action before it is saved to the conversation. The application does not send messages to an external email or chat channel.

## Architecture

The browser interacts only with the Next.js application. Next.js owns the UI, authentication and authorization checks, PostgreSQL access, retrieval, and persistence. A separate Python FastAPI service handles optional AI generation and calls OpenRouter using a server-side API key.

```mermaid
flowchart LR
  Agent[Support agent]
  UI[Next.js App Router UI]
  API[Next.js API route handlers]
  Auth[Signed app session and role checks]
  Retrieval[Brand-scoped keyword and optional pgvector retrieval]
  DB[(Supabase PostgreSQL)]
  Py[Python FastAPI agent service]
  AI[OpenRouter]

  Agent --> UI
  UI --> API
  API --> Auth
  Auth --> DB
  API --> DB
  API --> Retrieval
  Retrieval -->|Filtered policies with stable IDs and fusion ranks| API
  API -->|Internal token, message, policies| Py
  Py -->|Chat or embedding API key stays server-side| AI
  AI --> Py
  Py -->|Schema-validated response and cited policy IDs| API
  Py --> API
  API --> UI
  UI -->|Edited and approved response| API
  API -->|Persist message and AI log| DB
```

### Main components

| Component | Responsibility |
| --- | --- |
| `src/app/` | Next.js routes and pages for inbox, knowledge, team management, AI insights, login, and API endpoints. |
| `src/components/` | Conversation, message, knowledge, and reply UI components. |
| `src/pages/ConversationPage.jsx` | Client-side inbox state, filtering, reply generation, editing, and approval interactions. |
| `src/pages/InsightsPage.jsx` | Approval/edit rates, p50/p95 latency, cost estimates, retrieval strategy, and labeled baseline evaluation. |
| `src/lib/auth.js`, `src/proxy.js` | Signed HTTP-only session cookie creation/validation and protected page routing. API handlers additionally validate the active agent in PostgreSQL. |
| `src/lib/db.js` | Server-side PostgreSQL connection pool using `DATABASE_URL`. |
| `src/lib/retrieval.js` | Deterministic keyword matching, reciprocal-rank fusion, intent/risk checks, and policy-specific guardrails. |
| `src/lib/rate-limit.js` | Hashed PostgreSQL fixed-window limits for login and generation. |
| `src/app/api/` | Authenticated API operations for inbox, messages, brands, knowledge, agents, and reply generation. |
| `python/agent_service/main.py` | Token-protected FastAPI endpoints for constrained OpenRouter chat and batched embeddings; generated JSON and citations are validated before return. |
| `supabase/schema.sql`, `supabase/seed.sql` | PostgreSQL schema, indexes, access controls, and starter workspace data. |

Supabase is used as a managed PostgreSQL host. Application queries use Node's `pg` driver with `DATABASE_URL`; the browser does not connect directly to PostgreSQL or use Supabase Auth/Data API.

## Data flow

### Inbox and conversation handling

1. An agent signs in. Next.js checks the active agent record and bcrypt password hash, then creates a signed, HTTP-only session cookie with a 12-hour lifetime.
2. Protected pages and API handlers validate the session. API handlers also re-check that the account is still active; team-management operations require the admin role.
3. The inbox loads available brands and requests a brand's conversations. The API applies server-side search, status, priority, ordering, and pagination, returning matching conversations, messages, and queue counts.
4. An agent may update conversation status or priority, or assign it to themselves. Assignment changes and team-account administration are recorded in audit tables.

### Reply generation and approval

```mermaid
sequenceDiagram
  actor Support as Support agent
  participant UI as Next.js UI
  participant API as Next.js API
  participant DB as PostgreSQL
  participant Retrieval as Retrieval and guardrails
  participant Py as Python FastAPI
  participant AI as OpenRouter

  Support->>UI: Generate draft for selected conversation
  UI->>API: conversationId, brandId, latest customer message
  API->>DB: Validate conversation and load its brand/policies
  API->>Retrieval: Match message against that brand's policies
  alt No relevant policies
    Retrieval-->>API: Safe unsupported-request response
  else Relevant policies found
    Retrieval-->>API: Filtered policy entries
    API->>Retrieval: Check deterministic policy guardrails
    alt Guardrail applies
      Retrieval-->>API: Guardrail response
    else AI draft may be generated
      API->>Py: Brand, customer message, filtered policies, internal token
      Py->>AI: Constrained prompt and server-side API key
      AI-->>Py: Draft or provider error
      Py-->>API: Draft or error
    end
  end
  API->>DB: Insert AI interaction log
  API-->>UI: Draft, retrieved policies, log ID
  Support->>UI: Review/edit and approve
  UI->>API: Final response and optional AI log ID
  API->>DB: Insert agent message and update AI log
  API-->>UI: Saved response
```

Before any model call, the Next.js API checks that the requested brand matches the conversation's stored brand and retrieves policies for that brand only. The Python service receives only the customer message and the filtered policies; it does not connect to the database. Next.js logs the retrieved context and generated draft. The agent can edit the text and must explicitly approve it. Approval stores an `agent` message and updates the linked AI log; it does not deliver the message outside the application.

## Data model

```mermaid
erDiagram
  BRANDS ||--o{ KNOWLEDGE_ENTRIES : owns
  BRANDS ||--o{ CONVERSATIONS : scopes
  CUSTOMERS ||--o{ CONVERSATIONS : participates_in
  CONVERSATIONS ||--o{ MESSAGES : contains
  CONVERSATIONS ||--o{ AI_LOGS : records
  AGENTS o|--o{ CONVERSATIONS : assigned_to
  AGENTS o|--o{ AGENT_AUDIT_LOGS : acts_in
  AGENTS o|--o{ AGENT_AUDIT_LOGS : subject_of
  AGENTS o|--o{ KNOWLEDGE_ENTRY_VERSIONS : changes
  BRANDS ||--o{ KNOWLEDGE_ENTRY_VERSIONS : snapshots
  KNOWLEDGE_ENTRIES o|--o{ KNOWLEDGE_ENTRY_VERSIONS : history
  AGENTS o|--o{ AI_LOGS : feedback_author
  CONVERSATIONS ||--o{ CONVERSATION_ASSIGNMENT_LOGS : assignment_history
  AGENTS o|--o{ CONVERSATION_ASSIGNMENT_LOGS : assignment_actor
  AGENTS o|--o{ CONVERSATION_ASSIGNMENT_LOGS : previous_or_new_assignee

  BRANDS {
    uuid id PK
    text name
  }
  KNOWLEDGE_ENTRIES {
    uuid id PK
    uuid brand_id FK
    text category
    text title
    text content
  }
  KNOWLEDGE_ENTRY_VERSIONS {
    uuid id PK
    uuid entry_id
    uuid brand_id FK
    text action
    text category
    text title
    text content
    text change_reason
    uuid changed_by_agent_id FK
  }
  CUSTOMERS {
    uuid id PK
    text name
    text email
  }
  CONVERSATIONS {
    uuid id PK
    uuid brand_id FK
    uuid customer_id FK
    uuid assigned_agent_id FK
    text support_status
    text priority
  }
  MESSAGES {
    uuid id PK
    uuid conversation_id FK
    text sender
    text content
  }
  AI_LOGS {
    uuid id PK
    uuid conversation_id FK
    text customer_message
    text retrieved_context
    text ai_response
    text final_response
    text model
    integer latency_ms
    integer prompt_tokens
    integer completion_tokens
    text agent_feedback
  }
  AGENTS {
    uuid id PK
    text email
    text password_hash
    text role
    boolean active
  }
  AGENT_AUDIT_LOGS {
    uuid id PK
    uuid actor_agent_id FK
    uuid subject_agent_id FK
    text action
    jsonb details
  }
  CONVERSATION_ASSIGNMENT_LOGS {
    uuid id PK
    uuid conversation_id FK
    uuid actor_agent_id FK
    uuid previous_agent_id FK
    uuid new_agent_id FK
  }
  RATE_LIMIT_BUCKETS {
    text bucket_key PK
    integer request_count
    timestamp window_started_at
  }
```

The diagram omits timestamps and some non-key columns for readability. The authoritative table definitions and constraints are in `supabase/schema.sql`.

## Security and failure behavior

- Passwords are bcrypt-hashed. Session cookies are signed, HTTP-only, same-site, and secure in production.
- Admin role checks guard agent management. Active-agent status is rechecked in authenticated API handlers.
- Database credentials, session secrets, the internal Python service token, and the OpenRouter key are server-side environment variables.
- PostgreSQL queries use parameters. Conversation/brand consistency is checked server-side before policy retrieval.
- The Python `/generate` endpoint requires the shared internal token. The OpenRouter key is sent only in the provider request's authorization header and is not returned to Next.js or the browser.
- Missing/unavailable AI configuration or provider failures leave an editable manual-response path. Requests without relevant policy use a safe unsupported-request draft rather than sending unrelated context to the model.
- Human review is required. There is no external messaging integration, automated sending, queue, or retry system.

## Current boundaries and follow-up

The database currently represents one workspace with multiple brands; it does not implement per-agent brand membership or full multi-tenant isolation. Keyword retrieval is always available; pgvector and reciprocal-rank-fusion hybrid retrieval require current policy vectors, indexed using `npm run embeddings:index`. The 120 fictional cases measure exact category retrieval and heuristic abstention only. Generated-answer groundedness still needs human adjudication, and live pgvector comparisons require a connected database/provider run. Basic fixed-window limits use PostgreSQL and are appropriate for the current small deployment; a managed limiter is preferable if the app runs many instances or must withstand distributed attacks. External channel integrations, managed distributed rate limits, and resolution/satisfaction measurement are not implemented.

Knowledge changes are captured in `knowledge_entry_versions` with content snapshots, actor, action, and reason. CSV import validates a preview before writing rows in one transaction; export is brand-scoped. Policy embeddings are stored separately with a content hash so vectors from stale policy versions are excluded. AI interaction logs retain provider/model, latency, token usage when supplied, retrieval method, output citations, provider errors, employee feedback, and reviewer identity/time. The Insights page summarizes these records; it does not claim customer outcomes.

Login and reply-generation requests consume hashed fixed-window buckets in `rate_limit_buckets`. Authenticated API responses include an `X-Request-ID`. Approval saves use a client-generated UUID under a unique database constraint and are committed with the associated AI log update in one transaction.

## Running and validating

Apply `supabase/schema.sql` and `supabase/seed.sql`, configure the server-only values described in `.env.example`, and bootstrap the first admin with `npm run bootstrap-admin`. Start the web app with `npm run dev` and the separate Python service with `npm run python`.

The Insights page shows deterministic retrieval and abstention results for the fixed 120-case evaluation set against current database policies. It does not invoke OpenRouter for answer grading. `npm run eval:retrieval` uses live policy vectors and provider embeddings to compare keyword, pgvector, and hybrid retrieval. Answer groundedness and exact expected citations require reviewed output annotations. Cost estimates require both optional per-million token rates on the Python service and token usage from the provider. Automated checks include `npm test` and Python output validation tests; the production Next.js build runs with `npm run build`.
