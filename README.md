# CX Reply Assistant

**Support agents need fast responses, but a plausible reply can still be wrong if it uses the wrong brand policy, invents an exception, or overlooks a risky request.** CX Reply Assistant retrieves brand-scoped policy evidence, prepares an internal response sample, and leaves the decision and any customer contact with the employee.

The application never sends messages. It has no email/chat channel integration, delivery tracking, automated escalation, or auto-send mode.

## Product demo

**Demo GIF/video: not recorded yet.** The project includes a [two-minute recording script](docs/demo-script.md) and a local demo path so a sleeping free-tier service is not required for the recording. Do not treat a placeholder or the wallpaper as a product demo.

## Current evaluation results

The reproducible suite uses 120 explicitly fictional labeled cases (100 routine intent cases and 20 higher-risk or unsupported cases). These scores measure exact policy-category retrieval, not answer quality.

| Retrieval method | Overall exact category match (120) | Held-out exact category match (40) |
| --- | ---: | ---: |
| Keyword | 80.0% | 70.0% |
| pgvector | 44.2% | 50.0% |
| Hybrid | 49.2% | 67.5% |

The deterministic keyword baseline's abstention decision accuracy is 90% overall and 90% on held-out cases. The vector benchmark currently reports retrieval only; it does not score abstention or generated answers. Generated-answer groundedness and citation correctness still require captured model outputs and human adjudication.

The offline evaluation command prints a short summary, including the failure count; per-case details are saved in `evaluation/offline_report.json`. The retrieval command likewise prints summary metrics and saves per-case comparisons in `evaluation/retrieval_benchmark.json`.

Additional local guardrail checks: the two deterministic prompt-injection/cross-brand override examples are rejected (2/2), and the Python output contract tests pass (5/5). These are unit checks, **not** model adversarial pass rates. A provider disconnect during an in-flight validation retry has not been integration-tested here.

The held-out hybrid result is 2.5 percentage points below keyword and 17.5 points above pgvector alone. With only 10 policy records (five per fictional brand), this is an early comparison, not a settled retrieval choice. The baseline also overmatches or misses cases, and its heuristic abstention score incorrectly abstains on some routine questions. Labels are project-authored fictional examples, not a representative production distribution. See the [case set](evaluation/labeled_cases.json), [offline report](evaluation/offline_report.json), and [retrieval benchmark](evaluation/retrieval_benchmark.json).

## What happens to a support request

1. An employee opens a conversation and chooses the response format: chat, email, or phone script.
2. Next.js verifies the employee session and conversation-brand association.
3. Retrieval compares brand-scoped keyword results with optional current pgvector embeddings; hybrid mode fuses both rankings.
4. Deterministic risk and evidence checks may block generation and ask the employee to review.
5. Python calls the configured OpenRouter model. The model must return JSON containing a response and policy IDs. The service validates the schema and rejects citations outside the retrieved set; it retries one invalid output, then fails closed.
6. The employee sees the evidence, edits the sample, and chooses whether to save it to the internal conversation. Approval identity, time, edits, sources, model, usage, and retrieval strategy are recorded when available.

```mermaid
flowchart LR
  Employee --> Next[Next.js app and API]
  Next --> Auth[Session and brand checks]
  Auth --> Keyword[Keyword retrieval]
  Auth --> Vec[pgvector retrieval when indexed]
  Keyword --> Fuse[Keyword / vector / hybrid selection]
  Vec --> Fuse
  Fuse --> Guard[Evidence and risk gate]
  Guard -->|pass| Py[Python FastAPI]
  Guard -->|review required| Employee
  Py --> OR[OpenRouter]
  OR --> Validate[JSON schema and cited ID validation]
  Validate --> Employee
  Employee -->|edit and save| Audit[(Supabase PostgreSQL)]
  Next --> Audit
```

## Retrieval comparison

To compare keyword, pgvector, and hybrid retrieval on the same labeled cases, configure the app and agent, apply the schema, index policy vectors, then run:

```powershell
npm run db:push
npm run embeddings:index
npm run eval:retrieval
```

The benchmark writes `evaluation/retrieval_benchmark.json` with overall and held-out exact category-match rates. It uses vectors produced through the configured embedding model and current Supabase policy data. The first run exposed a bug: with five policy rows per brand, requesting eight vector results returned every policy for nearly every question. The retriever and benchmark were corrected to cap results at three and apply a minimum cosine similarity (`PGVECTOR_MIN_SIMILARITY`, default `0.35`); the table above is from the rerun with that fix. Set `RETRIEVAL_STRATEGY=keyword`, `pgvector`, or `hybrid` in the Next.js environment to select the runtime path; stale/missing policy embeddings are ignored and keyword retrieval is the fallback.

## Generated-answer evaluation

Schema and allowed-citation-ID validation are automated in the Python service. Groundedness and whether a response correctly abstained still require reviewed model outputs. The [answer-evaluation guide](evaluation/README.md) defines the annotation format. After reviewing fictional or approved de-identified drafts, score the human-reviewed JSON with:

```powershell
npm run eval:answers -- path\to\human-reviewed-results.json
```

It writes a sibling `.report.json` file. The repository includes an empty [review template](evaluation/answer_review_template.json); there are no adjudicated model outputs yet, so no generated-answer quality score is claimed. Keep customer data and private draft traces out of the public repository.

## Stack

- Next.js App Router, React, JavaScript
- Python FastAPI for model and embedding calls
- Supabase PostgreSQL over a server-only connection string; pgvector is optional until enabled and indexed
- OpenRouter for chat and embeddings
- App-managed employee accounts and human approval

## Quick start

See [docs/setup.md](docs/setup.md) for installation, environment setup, database migration, employee bootstrap, local services, and deployment notes. Locally, run `npm run dev` for the Next.js website/API and `npm run python` for the AI/embedding service; keep both terminals open when using AI features. Supabase PostgreSQL and OpenRouter are hosted dependencies, not local app processes. Database push, embedding indexing, and evaluations are one-shot commands that exit when finished. The README intentionally contains no login credentials. For a deployment that is asleep, use the health route to check readiness or record the local demo as described in [docs/demo-script.md](docs/demo-script.md).

## Live operating metrics

The authenticated Insights page reports approval rate, edit rate among approved drafts, p50/p95 recorded model latency, average cost where provider usage and token rates are present, errors, feedback, and retrieval strategy counts. These are operational telemetry, not customer satisfaction or resolution metrics. Empty/new databases correctly show no production result.

## Current limitations

- Retrieval and intent ranking remain heuristic; the baseline held-out retrieval score is only 70% and should not be used as a support accuracy claim.
- pgvector indexing and comparative results require applying the current schema and explicitly running the indexing/benchmark commands.
- Generated-answer groundedness, citation correctness, prompt-injection pass rates, and customer outcomes have not been measured on live model outputs yet.
- The fictional benchmark is small and authored by the project team; it must be expanded and reviewed against real, de-identified support examples before production reliance.
- The application stores an approved sample for employee use. It does not deliver it to a customer.

## Development checks

```powershell
npm test
npm run eval:offline
npm run eval:retrieval
python -m unittest discover -s evaluation -p "test_*.py"
```

Run `npm run eval:answers -- <reviewed-json-file>` only after human reviewers have labeled actual draft outputs; it is not a synthetic model-quality test.

See [system design](system_design.md), [implementation plan](IMPLEMENTATION_PLAN.md), and [evaluation notes](evaluation/README.md).
