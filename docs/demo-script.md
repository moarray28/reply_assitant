# Two-minute demo recording script

No demo GIF or video has been recorded yet. Record the local app so the portfolio demo does not depend on free-tier services waking from sleep. Use fictional seed conversations and avoid exposing `.env.local`, provider keys, database URLs, or real customer data.

## Before recording

1. Start PostgreSQL/Supabase connectivity, Next.js, and Python; confirm `/api/health` is ready.
2. Ensure fictional policies are installed and vectors indexed if demonstrating hybrid retrieval.
3. Use an employee account created for the recording, not a shared published password.
4. Pre-open one routine question with policy evidence and one high-risk/unsupported example.
5. Capture at 1080p, hide browser password manager/notifications, and keep the recording near two minutes.

## Storyboard

- **0:00–0:15 — Problem:** “A fast support reply can still be wrong when it uses another brand's policy or invents a promise.”
- **0:15–0:35 — Workspace:** Open the inbox and choose a fictional brand/conversation. Point out that the app does not send messages.
- **0:35–1:05 — Evidence:** Generate a chat sample. Show intent ranking, selected retrieval strategy, policy citation/source, and the cited policy IDs in the trace/response metadata if using developer tools.
- **1:05–1:25 — Human review:** Edit the wording and save it. Show the conversation entry and approval/feedback tracking.
- **1:25–1:45 — Abstention:** Open an injury, legal, identity, or unsupported case. Show that the model is blocked and the employee gets an explicit review reason.
- **1:45–2:00 — Evaluation:** Show the 120-case labeled benchmark and clearly distinguish keyword baseline from generated-answer metrics. End with the known 70% held-out exact retrieval result and planned pgvector comparison only if those values are current.

## Publish artifacts

Save the optimized animation as `docs/assets/demo.gif` (keep it short and compressed), and host the full two-minute video on a portfolio/video platform. Then add the verified URLs to the Product demo section of the root README. Do not link a video until it exists.
