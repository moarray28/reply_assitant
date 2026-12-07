# Architecture, Scale, Reliability, and Ownership

## Core request path

```mermaid
sequenceDiagram
  participant Support as Support agent
  participant UI as React UI
  participant API as Next.js route handlers
  participant PyAgent as Python FastAPI agent service
  participant DB as Supabase PostgreSQL
  participant AI as OpenRouter
  Support->>UI: Select brand and conversation
  UI->>API: Load conversations and knowledge
  API->>DB: Filter by stored conversation brand
  Support->>UI: Generate reply
  UI->>API: Conversation ID, brand ID, customer message
  API->>DB: Verify conversation and retrieve same-brand policies
  API->>PyAgent: Customer text and filtered brand policies
  PyAgent->>AI: Minimal prompt with retrieved policies only
  AI-->>PyAgent: Draft or provider error
  PyAgent-->>API: Draft or safe failure
  API->>DB: Log request, context, and draft
  API-->>UI: Draft, context, and log ID
  Support->>UI: Edit and approve
  UI->>API: Final text and log ID
  API->>DB: Save agent message and update final-response log
```

The UI calls Next.js route handlers for conversations, knowledge CRUD, reply generation, and approval. Next.js proxy and server pages validate signed app-session cookies. Route handlers use a PostgreSQL connection pool (`DATABASE_URL`) and app-managed role checks. Supabase provides PostgreSQL storage only; the application does not use Supabase Auth or the browser Data API. For supported requests, Next forwards only the selected-brand retrieval result to a token-protected Python service; Python alone calls OpenRouter.

## Local setup and environment

Copy `.env.example` to `.env.local`, set the Supabase PostgreSQL session-pooler connection string and a random `SESSION_SECRET`. The local testing admin is `admin@local.test` / `FreshersDemo!2026`; run `npm run bootstrap-admin` once after applying the SQL schema. Start Next.js with `npm run dev` and Python with `py -m uvicorn python.agent_service.main:app --reload --port 8000`. Keep `DATABASE_URL`, `SESSION_SECRET`, `AGENT_SERVICE_TOKEN`, and `OPENROUTER_API_KEY` server-only. Change the local demo password before shared or deployed use.

## Multi-brand isolation

The frontend brand picker is a convenience, not a trust boundary. For generation, the API verifies the conversation exists and compares its database brand ID with the requested brand ID. It then loads knowledge using that brand ID only. The model receives only the filtered entries. The API verifies the signed app-session cookie and requires an active agent session before accessing PostgreSQL. Browser roles have no table grants or RLS policies in Supabase's Data API.

For a multi-tenant product, add agent-to-brand membership and enforce membership in every server query for conversations, knowledge, messages, and logs. Do not rely on RLS alone while the app connects as the database owner; use a restricted database role and transaction-scoped user context if database-enforced tenant policies are required. Never infer access from user-supplied brand IDs alone.

## Evolution for 500 brands, 5,000 agents, millions of messages, and multiple channels

Keep the Next.js API and Python agent service stateless and scale their instances behind a load balancer or API gateway. Put the React bundle behind a CDN. Use Supabase/PostgreSQL with connection pooling, indexes on tenant/brand and conversation/time columns, and query pagination. Measure database load before adding read replicas or partitioning messages by time/tenant.

At larger scale:

- Use explicit tenant and agent-membership authorization in route handlers, backed by database constraints and appropriately scoped database roles.
- Introduce cursor pagination and partition large message/log tables when measured query or maintenance costs justify it.
- Move slower AI and webhook work to a queue with bounded retries, idempotency keys, and a dead-letter path.
- Use a channel adapter layer to normalize email, chat, and messaging provider events into the same conversation/message model.
- Consider hybrid full-text and vector retrieval with mandatory brand/tenant metadata filters only if evaluation demonstrates keyword retrieval misses relevant policies.
- Centralize model routing, rate limits, token accounting, redaction, and provider fallback in an AI gateway.
- Add observability for request latency, retrieval results, AI provider errors, token use, database query health, and final-response outcomes.

Do not add Kafka, Redis, vector infrastructure, or microservices until traffic and operational measurements establish a need.

## Reliability and correctness

- Validate payload shape and conversation/brand association at the API.
- Keep retrieval deterministic and scoped before any AI request.
- Use a time-limited server-side AI request, validate provider status and output, and preserve an editable manual draft on failure.
- Keep a previous successful suggestion when regeneration fails.
- Require a human approval step; never automatically send.
- Record retrieved context and output, then store the agent's final response.
- Use database transactions or a Postgres RPC to atomically save the final message and update its AI log before production use.
- Add idempotency keys for approval requests to prevent duplicate messages if a client retries.
- Keep evaluation cases for supported policies, cross-brand isolation, unsupported questions, out-of-policy requests, edits, and provider failure.

## AI cost investigation

No production or provider usage has been observed for this repository, so there are no measured costs to claim. Investigate cost with real usage in this order:

1. Measure request count, prompt/completion tokens, provider/model, latency, retries, regeneration count, and cost by brand and use case.
2. Attribute cost to repeated calls, oversized history/context, output length, model selection, and retry/regeneration behavior.
3. Send only the latest customer message and the smallest relevant knowledge entries. Avoid sending full histories unless an evaluation proves they are needed.
4. Put output-token limits and request timeouts in place. Debounce duplicate generation actions and use idempotency where appropriate.
5. Compare a lower-cost model and caching of stable retrieval results against a fixed evaluation set; do not cache generated replies across different customer contexts.
6. Monitor answer quality and policy violations alongside token/cost changes. Revert cost changes that measurably harm correctness.

The integration bounds output size, sends a compact brand-filtered prompt, applies bounded retries under the Next.js request timeout, records provider/model latency and usage where returned, and applies basic database-backed request limits. Optional configured rates produce estimated token costs; the Insights page also compares deterministic retrieval against fixed cases. Neither estimates are billing records nor the retrieval checks a measure of generated-answer quality.
