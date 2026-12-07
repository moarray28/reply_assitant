# AI-Powered CX Reply Assistant

A Next.js customer-support workspace with app-managed agents, Supabase PostgreSQL storage, brand-specific policy retrieval, server-side OpenRouter drafts, and human approval.

## Stack and design

- **Next.js 16 App Router:** server-rendered protected pages and API route handlers.
- **Inbox:** server-side conversation search across customer/order/message, status and priority filters, pagination, queue counts, assignment to self, and persistent status/priority changes.
- **Knowledge lifecycle:** policy change history with actor/reason, CSV export, validated CSV preview/import, and transactional version snapshots for create/update/delete/import.
- **AI quality and accountability:** deterministic intent ranking, evidence sufficiency guardrails, employee-visible policy citations, review-required abstention, reviewer identity and approval timestamp, edit tracking, agent draft feedback, model/latency/token telemetry, and a live Insights page.
- **Reliability:** PostgreSQL-backed login and generation limits, request IDs on authenticated API responses, readiness checks, and idempotent transactional approval saves.
- **Supabase:** PostgreSQL storage only. The app connects with `DATABASE_URL`; it does not use Supabase Auth, Supabase client libraries, Data API, or Edge Functions.
- **Agent accounts:** stored in the `agents` table. Passwords are bcrypt-hashed; signed HTTP-only cookies hold short-lived app sessions. Administrators create accounts, change roles, activate/deactivate access, and inspect the audit trail from **Team**.
- **User setup:** the project owner bootstraps the first admin with a one-time local command; Supabase Auth is not involved.
- **PostgreSQL driver:** Node `pg` connection pool talks directly to the database connection string.
- **Python AI agent:** FastAPI owns the guarded OpenRouter call. Next.js sends it only the already brand-filtered policies over an internal token-protected endpoint.
- **Retrieval and intent:** deterministic keyword/category matching plus a ranked intent score, scoped by the conversation's stored brand before AI is called.
- **Response samples:** employees can request chat, email, or phone-script wording. Every result is an internal sample; employees inspect the cited evidence, edit it, and approve it into the conversation. This app never sends or auto-sends messages.

```mermaid
flowchart LR
  Agent[Agent] --> Next[Next.js pages and route handlers]
  Next -->|signed httpOnly session cookie| AppAuth[App-managed login and roles]
  Next -->|DATABASE_URL over TLS| DB[(Supabase PostgreSQL)]
  Next --> Retrieval[Brand-scoped policy retrieval and guardrails]
  Retrieval -->|filtered policies + internal token| Py[Python FastAPI agent]
  Py -->|server-side prompt and API key| AI[OpenRouter]
  Py --> Next
  Next -->|sample, intent rank, citations, review trace| Agent
```

The request path is: app-managed agent login → signed cookie session → select conversation → Next.js verifies the session and conversation-brand match → load only that brand's policies → apply safe deterministic guardrails or call the Python agent → Python sends a small policy-grounded prompt to OpenRouter → Next.js logs context and draft → agent edits and approves → save final message and log. No response is sent to an external channel.

## Supabase database setup

1. Create a Supabase project. No Supabase Auth users are needed.
2. Set `DATABASE_URL` in `.env.local` from the project dashboard's **Connect** panel, then run `npm run db:push` to apply `supabase/schema.sql` followed by `supabase/seed.sql`. You can also paste those two files into the Supabase SQL Editor in that order. Re-run `npm run db:push` after schema updates; the DDL and seed are designed to be re-applied safely.
3. In the project dashboard, open **Connect** and copy the **Session pooler** PostgreSQL connection string. Put it in `DATABASE_URL`. It contains the actual pooler host and user; replace and URL-encode the database password if needed.
4. Tables have RLS enabled without browser/API policies, and direct grants to `anon`/`authenticated` are revoked. The app uses the PostgreSQL connection directly from the Next server.

For IPv4-compatible free projects, Supabase provides a shared pooler. Session mode at port 5432 is suitable for this long-running Node app. Take the host and username from the dashboard’s Connect panel instead of composing them yourself. See [Supabase’s PostgreSQL connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres).

## Create the first administrator and agents

Supabase does not create or manage app users. The project owner bootstraps the first administrator locally. These are the included **local testing credentials**:

| User | Password |
| --- | --- |
| `admin@local.test` | `FreshersDemo!2026` |

They are created in your own database only after the schema is applied and `npm run bootstrap-admin` is run. Change the password before using any shared or deployed environment.

```powershell
# Only if .env.local does not exist yet; do not overwrite an existing local config.
Copy-Item .env.example .env.local
# Set DATABASE_URL, SESSION_SECRET, INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD in .env.local
npm install
npm run db:push
npm run bootstrap-admin
npm run dev
```

Open `http://localhost:3000` and sign in with the local testing credentials above. The admin can create accounts, change roles, activate/deactivate access, and inspect an audit trail on the **Team** page. Authenticated APIs re-check active account state from PostgreSQL; deactivated accounts lose API access even if a browser still has a session cookie. The system prevents removing the last active administrator. Changes are committed together with their audit event. Passwords must be at least 12 characters and are stored as bcrypt hashes. After the first admin is created, remove `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` from `.env.local`; the bootstrap command refuses to create another initial admin when any agent exists.

If login or AI generation fails, open `http://localhost:3000/api/health`. It reports PostgreSQL, Python agent-service reachability, and whether the server-side OpenRouter key is configured; it never returns secret values. For local development, both services must be running in separate terminals. If the agent service is unreachable, start it with `py -m uvicorn python.agent_service.main:app --reload --port 8000`, and make sure `AGENT_SERVICE_URL=http://127.0.0.1:8000` and `AGENT_SERVICE_TOKEN` matches in `.env.local`. If OpenRouter rejects a request, the inbox now displays its bounded provider error detail. If PostgreSQL is unavailable, copy the connection string directly from Supabase **Dashboard → Connect** into `.env.local`, confirm the project is active, then restart Next.js. Do not use the example host from `.env.example` as a real connection string.

The browser calls the same-origin Next.js `/api/generate-reply` endpoint; CORS does not apply to the Next.js-to-Python or Python-to-OpenRouter server calls. If DevTools reports a CORS error, verify that the frontend is not configured to call the Python service URL directly. On Render Free, both web services can spin down after 15 minutes idle and the first request can wait about a minute for service startup; warm both services before a demo. Once both are awake, inspect the `/api/health` response and service logs to distinguish database, Python startup, and model latency. The request deadlines are bounded so the agent service can return a timeout response to Next.js first.

Generate a strong `SESSION_SECRET` (32+ characters). Keep it and `DATABASE_URL` out of source control. `DATABASE_URL` grants database access, so it must remain server-only. Rotate the initial admin password out of band by creating a replacement admin account before deactivating or removing the old one; self-service password reset is not included yet.

## Environment variables

See `.env.example` for a copyable template.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Supabase PostgreSQL Session pooler connection string, server-only |
| `SESSION_SECRET` | Signs the app’s HTTP-only login cookie |
| `INITIAL_ADMIN_EMAIL` | One-time first-admin setup input |
| `INITIAL_ADMIN_PASSWORD` | One-time first-admin setup input |
| `AGENT_SERVICE_URL` | Internal URL for the Python FastAPI service |
| `AGENT_SERVICE_TOKEN` | Shared internal secret configured in Next.js and Python |
| `OPENROUTER_API_KEY` | Optional Python-service-only AI key; absent means manual fallback |
| `OPENROUTER_MODEL` | Optional OpenRouter model selection |
| `OPENROUTER_SITE_URL` | Optional OpenRouter attribution URL |
| `OPENROUTER_INPUT_COST_PER_MILLION` | Optional input-token rate in USD per million tokens, used only for estimates |
| `OPENROUTER_OUTPUT_COST_PER_MILLION` | Optional output-token rate in USD per million tokens, used only for estimates |

## Local development and deployment

Requirements: Node.js 20.19+ and npm for the Next.js app, plus Python 3.10+ and pip for the separate FastAPI agent service.

```powershell
npm install
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r python/requirements.txt
```

Configure `.env.local` with `DATABASE_URL`, `SESSION_SECRET`, `AGENT_SERVICE_URL`, and a matching random `AGENT_SERVICE_TOKEN`. Put the OpenRouter key in that file for local use; the Python service reads it but never returns it to Next.js or the browser. Apply schema and seed SQL, then bootstrap the admin. Start the services in two terminals:

```powershell
# Terminal 1
npm run dev

# Terminal 2, with the Python virtual environment active
py -m uvicorn python.agent_service.main:app --reload --port 8000
```

If OpenRouter is missing or either service fails, the reply remains manually editable.

`render.yaml` describes a Node-hosted Next.js app and a separate Python agent service. Set `DATABASE_URL` and `SESSION_SECRET` on Next.js; set `AGENT_SERVICE_TOKEN`, `OPENROUTER_API_KEY`, and `OPENROUTER_MODEL` on Python; set the matching agent URL/token on Next.js. Bootstrap the first admin from a secure machine using the production database connection string, then remove bootstrap credentials. Do not deploy as a static export. If the two services are deployed separately, configure the Next service with the Python service's URL and keep the internal token identical on both sides.

## Security and limitations

- Database credentials and the AI provider key never enter client components.
- Login sessions expire after 12 hours and use `HttpOnly`, `SameSite=Lax`, and `Secure` cookies in production.
- Login and generation have database-backed fixed-window limits. Before broad public exposure, assess shared-IP abuse, proxy behavior, and whether a managed rate-limit service is needed for multiple app instances.
- The initial roles are `admin` and `agent`. Admin-only routes protect agent management.
- The database currently represents one workspace; brand-based retrieval isolation is enforced by server queries and conversation-brand validation.
- Retrieval is intentionally simple; assess it with the included deterministic cases before considering embeddings.
- The app never sends or auto-sends customer messages. “Approve & Save Draft” stores an employee-approved response in the conversation for the employee to use outside the app. There is no channel integration, delivery tracking, or automated escalation path.
- Intent ranking is a transparent deterministic baseline over configured phrases, not a calibrated probability. Its confidence score is a routing heuristic and should be evaluated against labeled cases before operational thresholds are treated as reliable.
- Citations currently identify the brand, knowledge category/title, and policy update date. They point to stored policy entries, not page-level locations in an uploaded source document.
- There is no Supabase Auth or Supabase Data API dependency in the application runtime.

## System design at a glance

The browser talks only to Next.js. Next.js validates the signed app session and active agent against PostgreSQL, checks the selected conversation and brand, and serves paginated inbox results from server-side search/status/priority filters. Agents can assign a conversation to themselves and update its support status and priority; assignment changes are recorded. For an AI sample, Next.js ranks intent, retrieves matching brand policies, and checks for missing evidence, weak intent signals, and potentially conflicting entries. If the checks fail, it shows an employee review-required message and the available evidence without calling the model. Otherwise, Next.js sends the customer message and filtered policies to the token-protected FastAPI agent service, which prepares the requested chat, email, or phone-script sample using OpenRouter. The employee sees the sample, intent ranking, citations, and review reason, then may edit and save it to the conversation. This application never delivers messages to customers.

Supabase is the managed PostgreSQL host only. The Next.js server uses `pg` and `DATABASE_URL`; browser code never connects to Supabase. The Python service does not connect to the database. Application agents are bcrypt-hashed records in the `agents` table, and Supabase Auth is not part of login.

Current boundaries: retrieval and intent ranking use deterministic phrases, there is one workspace with multiple brands, and approval means save a response sample in the app for external use by an employee. There is no auto-send mode, channel integration, delivery tracking, or automated escalation. Agents can self-assign; administrators can assign to any active agent. Inbox rows show time to the first saved agent reply. Insights report draft volume, feedback, token totals, provider errors, latency, optional estimated model cost, and deterministic retrieval results against the fixed cases. Cost estimates require optional provider rates and token usage; they are not billing amounts. These metrics do not measure customer satisfaction or resolution. Managed multi-instance rate limits remain future work.

## Remaining project work

The product includes policy restore and retrieval-impact preview, fixed-case retrieval reporting, optional estimated cost attribution, bounded provider retries, inbox first-response timing, and administrator assignment. The remaining deployment-specific work is to apply the current SQL to your Supabase project, configure production secrets and model rates, bootstrap the production administrator, deploy both services, and complete a live database-backed workflow review. Those steps require access to your Supabase and hosting accounts. External customer messaging, workspace tenancy, managed distributed rate limits, and password reset are future product capabilities.

## Evaluation

`evaluation/test_cases.json` contains fixed cases. The Insights page evaluates database-backed policy retrieval against the category expectations and forbidden terms; it does not call an LLM or claim generated-answer quality. `npm test` runs the unit checks; the UI, database, and provider flows need configured credentials.

See [system_design.md](system_design.md) for the architecture and data-flow diagrams, and [docs/architecture-and-ownership.md](docs/architecture-and-ownership.md) for scaling and reliability discussion.
