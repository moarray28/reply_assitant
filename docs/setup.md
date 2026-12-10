# Local setup and deployment

## Requirements

- Node.js 20.19+ and npm
- Python 3.10+ and pip
- Supabase PostgreSQL connection string (the app uses Supabase only as a database)
- OpenRouter key for model calls and optional embeddings

## Configure

From the repository root:

```powershell
Copy-Item .env.example .env.local
npm install
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r python/requirements.txt
```

Edit `.env.local`. Use the connection string copied from Supabase Dashboard → Connect. Set a strong `SESSION_SECRET` and generate a random `AGENT_SERVICE_TOKEN`. Configure the same service token in the Python process and the Next.js process. Keep `OPENROUTER_API_KEY` server-side in the Python service; never use a `NEXT_PUBLIC_` prefix. `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` are one-time bootstrap values, not shared test credentials.

Important variables:

| Variable | Used by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Next.js | PostgreSQL connection (Session pooler recommended for local long-running Node) |
| `SESSION_SECRET` | Next.js | Signs the HTTP-only application session |
| `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD` | bootstrap script | Create the first app-managed administrator once |
| `AGENT_SERVICE_URL`, `AGENT_SERVICE_TOKEN` | Next.js | Internal call to Python service |
| `AGENT_SERVICE_TOKEN` | Python | Authenticates internal Next.js requests |
| `OPENROUTER_API_KEY` | Python | Server-side chat and embedding requests |
| `OPENROUTER_MODEL` | Python | Chat model slug |
| `OPENROUTER_EMBEDDING_MODEL` | Python | Embedding model; defaults to `openai/text-embedding-3-small` |
| `RETRIEVAL_STRATEGY` | Next.js | `keyword`, `pgvector`, or `hybrid` (hybrid is default; keyword fallback applies if no current vectors exist) |
| `PGVECTOR_MIN_SIMILARITY` | Next.js | Minimum cosine similarity for a policy match; initial default `0.35`, tune on held-out cases |

The Python service uses the OpenRouter embeddings endpoint documented [here](https://openrouter.ai/docs/api/api-reference/embeddings/create-embeddings). Embedding requests incur provider usage and may be billed according to the selected model.

## Database and administrator

```powershell
npm run db:push
npm run bootstrap-admin
```

The schema enables the `vector` PostgreSQL extension and creates the 1536-dimensional policy embedding table. If your Supabase project rejects `CREATE EXTENSION vector`, enable `vector` from Database → Extensions and rerun `npm run db:push`. The app uses a direct server-side `pg` connection and does not use Supabase Auth or browser Data API access.

After bootstrap, remove the initial-admin values from `.env.local`. There are no shared project login credentials. The admin creates employee accounts from the Team page.

## Which command needs which service?

| Command | What it does | Needs Next.js running? | Needs Python running? | Needs Supabase reachable? |
| --- | --- | --- | --- | --- |
| `npm run db:push` | Applies SQL schema and seed data; exits | No | No | Yes |
| `npm run dev` | Starts the Next.js website and its API | It is the app | No, unless using AI routes | Yes |
| `npm run python` | Starts the FastAPI AI/embedding service; keep the terminal open | No | It is the service | No |
| `npm run embeddings:index` | Embeds current policy rows and stores vectors | No | Yes | Yes |
| `npm run eval:retrieval` | Compares keyword, vector, and hybrid search on labeled cases | No | Yes | Yes |

`npm run python` automatically uses `.venv` if it exists, then falls back to the system Python launcher. Stop it with Ctrl+C when finished. `npm run db:push`, indexing, and evaluation are one-time commands; they do not serve the website.

## Start both services

Terminal 1:

```powershell
npm run dev
```

Terminal 2 (uses `.venv` automatically when present):

```powershell
npm run python
```

Open `http://localhost:3000`. Health: `http://localhost:3000/api/health`; Python health: `http://127.0.0.1:8000/health`.

## Vector indexing and retrieval benchmark

After applying the schema and starting Python with an OpenRouter embedding-capable key:

```powershell
npm run embeddings:index
npm run eval:retrieval
```

Re-run `npm run embeddings:index` after adding/updating policy content. The runtime compares current content hashes and ignores stale vectors; keyword retrieval remains the fallback. The indexing and benchmark commands use provider calls. The benchmark writes `evaluation/retrieval_benchmark.json`; review it before publishing the comparison numbers.

## Quality evaluation

```powershell
npm test
npm run eval:offline
python -m unittest discover -s evaluation -p "test_*.py"
```

The offline command checks deterministic retrieval and abstention behavior on fictional labels. For generated-answer groundedness/citation evaluation, follow [evaluation/README.md](../evaluation/README.md) and annotate saved outputs; the project does not infer ground truth from model text.

After at least one reviewer has labeled real draft traces, score the annotation file with:

```powershell
npm run eval:answers -- evaluation\human-reviewed-results.json
```

This reads the reviewed JSON and writes `evaluation\human-reviewed-results.json.report.json`. The input file is intentionally not committed because draft traces can contain customer data. Use fictional cases for public demos and never treat model-generated self-scores as independent evaluation.

## Deployment notes

`render.yaml` describes a Next.js service and a separate Python service. Configure secrets in each service dashboard, set the Next.js `AGENT_SERVICE_URL` to the deployed Python service URL, and share only the internal service token between them. Free web services can spin down when idle; the first request may be delayed by startup. Record a local product demo so interviews do not depend on a live free-tier wake-up.

Before deployment, apply the current SQL, run vector indexing if enabling pgvector/hybrid retrieval, bootstrap the first admin securely, remove bootstrap credentials, and verify `/api/health` and a full employee review/save flow.
