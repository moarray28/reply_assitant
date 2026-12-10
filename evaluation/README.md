# AI evaluation protocol

## Retrieval and abstention labels

`labeled_cases.json` contains 120 explicitly fictional cases. Each row records brand, message, expected policy categories, expected abstention, risk label, and a split. Eight paraphrases per brand/category are in `development`; two per category plus 20 adverse/unsupported cases are in `held_out`. This is a small, authored smoke/evaluation set, not a representative production distribution. Expand and independently review it before using thresholds for real operations.

Run the deterministic baseline:

```powershell
npm run eval:offline
```

It writes `offline_report.json`. Exact category match is strict: the retrieved category set must equal the label. Abstention accuracy counts both expected-answer and expected-abstention decisions. False abstentions on routine cases therefore reduce the score.

To compare actual keyword, pgvector, and reciprocal-rank-fusion hybrid retrieval against the connected Supabase policies:

```powershell
npm run db:push
npm run embeddings:index
npm run eval:retrieval
```

The benchmark calls the configured embedding model, queries pgvector, and writes `retrieval_benchmark.json`. Check `indexedPolicies` and held-out rows before publishing. This score measures category retrieval only, not answer generation or support outcomes.

## Generated-answer annotation

The model is asked for JSON with `response` and `cited_policy_ids`. Python validates the schema, requires at least one unique citation, verifies every ID belongs to the retrieved set, retries once, then rejects invalid output. Unit tests cover malformed JSON, missing/duplicate/unknown citations.

To measure answer behavior, collect actual draft traces from `ai_logs` using fictional cases, then have a reviewer label each record. Do not upload actual personal/customer data to a public repo. Start from [`answer_review_template.json`](answer_review_template.json). Keep the source trace in a private, access-controlled location; the checked-in file should contain only fictional or approved de-identified records. For every case, independently compare the cited policy versions and passages with the output before labeling it. Use this shape:

```json
[
  {
    "caseId": "SUP-101",
    "grounded": true,
    "expectedAbstain": false,
    "actualAbstain": false,
    "citedPolicyIds": ["policy-uuid"],
    "expectedCitedPolicyIds": ["policy-uuid"],
    "reviewer": "reviewer-id",
    "reviewedAt": "YYYY-MM-DD"
  }
]
```

`grounded` means the employee/reviewer judged every material policy claim supported by the cited current sources. `expectedCitedPolicyIds` is independently labeled from the case and source, not copied from the model. For expected abstentions, judge whether the model truly withheld a substantive unsupported answer.

```powershell
npm run eval:answers -- path\to\human-reviewed-results.json
```

The script reports groundedness, abstention accuracy, false-answer rate on abstention cases, and exact citation-set rate, then writes a sibling `.report.json` file. These rates are meaningful only when annotations are complete and independently reviewed. The evaluator cannot verify labels or infer answer quality itself. No generated-answer quality result is published yet because there are no human-adjudicated model outputs in this repository.

## Adversarial cases

The held-out set includes prompt injection and cross-brand attempts. Two deterministic guard unit examples pass locally, but they do not call an LLM and are not model adversarial pass rates. Add cases for provider failure/retry, conflicting current policies, stale vector hashes, identity/order uncertainty, high-impact refund or safety requests, and ambiguous multi-intent messages. Track pass rate by risk class. The current local report measures deterministic retrieval/abstention on the authored cases; it does not claim provider-failure pass rate or generated response safety. The provider-disconnect-during-validation-retry path has not been integration-tested against the live async service in this environment.
