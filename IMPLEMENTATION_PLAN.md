# CX Reply Assistant — Product Plan

## Product overview

CX Reply Assistant is a customer support workspace for teams that manage multiple brands. It helps agents find relevant brand policies, draft a grounded response with AI, review and edit that draft, then save an approved reply to the conversation. People remain in control of every customer response.

The application uses Next.js for the web experience, server-side APIs, and access control; Python FastAPI for AI orchestration; Supabase-hosted PostgreSQL for application data; and OpenRouter for model access. Application agents are managed in the app. Supabase provides storage only.

## Current capabilities

- App-managed admin and agent accounts, bcrypt password storage, signed HTTP-only sessions, account activation, role changes, and an auditable team history.
- Brand-aware inbox with search, status and priority filters, pagination, queue counts, first-response timing, assignment, and assignment history.
- Brand-scoped knowledge management with CSV preview/import/export, version history, change reasons, restore, and retrieval-impact preview.
- Policy-grounded AI drafts through a token-protected Python service, with unsupported-request handling and a manual fallback when AI is unavailable.
- Structured model output validated against a response/cited-policy-ID schema. Cited IDs must be unique and belong to the retrieved evidence set; one corrective retry is allowed, then the result fails closed.
- Keyword, pgvector, and reciprocal-rank-fusion hybrid retrieval paths, content-hash invalidation for stale vectors, policy embedding indexing, and a same-case retrieval benchmark command.
- Ranked intent signals and an explicit heuristic confidence score, displayed with the matching policies so an employee can spot ambiguous cases.
- Employee-visible policy evidence with brand/category/title/update-date citations. Missing evidence, weak intent confidence, selected high-risk signals, or multiple matching entries in one category block model drafting and ask the employee to review.
- Chat, email, and phone-script samples. Human review and editing are required before saving a sample to the conversation. The application never sends or auto-sends messages and has no channel delivery tracking or automated escalation path.
- Approval stores the reviewing employee ID and timestamp with the AI interaction, keeps the final approved text, and records the edited version separately when it differs from the generated sample.
- AI interaction logs, provider errors, token and latency telemetry, agent feedback, optional cost estimates, and fixed-case retrieval reporting.
- Operational AI metrics for approval/edit rates, p50/p95 latency, average cost per priced draft, and recorded retrieval strategy.
- 120 fictional labeled retrieval/abstention cases with development/held-out splits, plus human-annotation harness for generated-answer groundedness and citation correctness.
- PostgreSQL-backed rate limits, request IDs, readiness diagnostics, bounded provider retries, and idempotent approval writes.
- Responsive teal, stone, and charcoal interface with a locally bundled support-network wallpaper.

## System boundaries

- The browser talks to Next.js only. `DATABASE_URL`, session secrets, internal service tokens, and the OpenRouter key remain server-side.
- Next.js validates sessions and conversation/brand association, then retrieves only the selected brand's policies.
- Python receives the latest customer message and already-filtered policy context. It does not connect to the database.
- Keyword retrieval is the measured baseline. pgvector and hybrid retrieval are implemented but their comparative scores are pending a connected Supabase/OpenRouter benchmark run.
- The 120-case local report measures exact category retrieval and heuristic abstention only. It does not grade generated language. Current keyword held-out exact category match is 70%; labels are project-authored fictional cases and are not representative of real support distributions.
- The Python service validates response JSON and citation IDs against retrieved policy records and fails closed after one retry. Semantic groundedness still needs human adjudication on captured outputs.
- Intent ranking uses explicit phrase matches and an uncalibrated heuristic score, not a probability. Thresholds need evaluation against labeled examples before they can support operational claims.
- Current citations refer to the policy records in the app (brand, category, title, update date); they do not yet carry page/section locations from uploaded documents.
- The fixed evaluation report checks retrieved policy categories and forbidden retrieved terms. It does not grade generated language or measure customer outcomes.
- Cost values are estimates requiring configured token rates and provider usage metadata. They are not billing records.
- The current data model is a single workspace with multiple brands. It does not provide tenant membership controls or external channel delivery.

## Technical stack

- Next.js 16 App Router and React
- JavaScript and PostgreSQL (`pg`)
- Python 3.10+ and FastAPI
- Supabase PostgreSQL through a pooled connection string
- OpenRouter called from the Python service
- Dark charcoal, warm stone, and teal styling

## Local setup

See [docs/setup.md](docs/setup.md) for environment configuration, schema migration, bootstrap, service startup, vector indexing, and deployment.

Local bootstrap credentials are documented in `README.md`. Remove the one-time bootstrap environment values after creating the first administrator and replace the demo password before shared use.

## Planned product work

1. **Deployment:** apply the current schema to the production Supabase project, configure secrets, deploy both services, and verify a database-backed workflow.
2. **Account recovery:** implement a secure password reset and administrator-initiated password rotation flow.
3. **Workspace isolation:** add workspace membership and enforce tenant boundaries in all routes and database operations before supporting multiple customer organizations.
4. **AI quality:** expand and independently review the fictional held-out set, capture model outputs, and publish groundedness/citation/abstention rates from independent human adjudication against a human-reviewed baseline.
5. **Evidence quality:** ingest versioned source documents and preserve section/page anchors so employees can open the exact source passage; add reviewed contradiction and coverage checks.
6. **Operations at scale:** evaluate managed distributed rate limiting, centralized logs, and asynchronous AI jobs against deployment traffic and reliability needs.

## Product completion checks

- An administrator can sign in, manage agents, and assign work.
- Agents can search conversations, inspect brand policies, and update queue status and priority.
- Draft generation uses only the conversation's brand context and provides a manual path if the AI service fails.
- The agent can edit and approve a draft, and retries do not create duplicate saved messages.
- Policy changes are versioned, restorable, and visible in retrieval-impact reporting.
- Operational metrics are labeled according to their limits and do not imply billing or customer-outcome measurements.
- The app contains no customer-channel send operation; generated chat, email, and phone content remains an employee-reviewed sample.
- Production deployment has been configured and verified against the actual database and service accounts.
