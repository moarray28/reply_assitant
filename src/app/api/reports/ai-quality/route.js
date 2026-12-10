import { NextResponse } from 'next/server'
import { withAuth } from '../../_lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withAuth(async ({ database }) => {
    const [{ rows: totals }, { rows: feedback }, { rows: models }, { rows: retrieval }] = await Promise.all([
      database.query(`SELECT COUNT(*) FILTER (WHERE ai_response IS NOT NULL AND model IS NOT NULL)::int AS "totalDrafts",
        COUNT(*) FILTER (WHERE provider_error IS NOT NULL)::int AS "providerErrors",
        COUNT(*) FILTER (WHERE approved_at IS NOT NULL AND model IS NOT NULL)::int AS "approvedDrafts",
        COUNT(*) FILTER (WHERE agent_edited_response IS NOT NULL AND model IS NOT NULL)::int AS "editedDrafts",
        ROUND(100.0 * COUNT(*) FILTER (WHERE approved_at IS NOT NULL AND model IS NOT NULL) / NULLIF(COUNT(*) FILTER (WHERE ai_response IS NOT NULL AND model IS NOT NULL), 0), 1) AS "approvalRatePercent",
        ROUND(100.0 * COUNT(*) FILTER (WHERE agent_edited_response IS NOT NULL AND model IS NOT NULL) / NULLIF(COUNT(*) FILTER (WHERE approved_at IS NOT NULL AND model IS NOT NULL), 0), 1) AS "editRateOfApprovedPercent",
        ROUND(AVG(latency_ms))::int AS "averageLatencyMs",
        percentile_cont(0.50) WITHIN GROUP (ORDER BY latency_ms)::int AS "p50LatencyMs",
        percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)::int AS "p95LatencyMs",
        SUM(prompt_tokens)::int AS "promptTokens", SUM(completion_tokens)::int AS "completionTokens",
        COALESCE(SUM(estimated_cost_usd), 0)::float8 AS "estimatedCostUsd",
        COUNT(estimated_cost_usd)::int AS "pricedDrafts",
        ROUND(AVG(estimated_cost_usd)::numeric, 8)::float8 AS "averageCostPerPricedDraftUsd"
        FROM ai_logs`),
      database.query(`SELECT agent_feedback AS feedback, COUNT(*)::int AS count
        FROM ai_logs WHERE agent_feedback IS NOT NULL GROUP BY agent_feedback`),
      database.query(`SELECT model, COUNT(*)::int AS count, ROUND(AVG(latency_ms))::int AS "averageLatencyMs",
        SUM(prompt_tokens)::int AS "promptTokens", SUM(completion_tokens)::int AS "completionTokens",
        COALESCE(SUM(estimated_cost_usd), 0)::float8 AS "estimatedCostUsd",
        COUNT(estimated_cost_usd)::int AS "pricedDrafts"
        FROM ai_logs WHERE model IS NOT NULL GROUP BY model ORDER BY count DESC LIMIT 10`),
      database.query(`SELECT retrieval_method AS method, COUNT(*)::int AS count,
        ROUND(AVG(latency_ms))::int AS "averageLatencyMs",
        percentile_cont(0.50) WITHIN GROUP (ORDER BY latency_ms)::int AS "p50LatencyMs",
        percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)::int AS "p95LatencyMs"
        FROM ai_logs GROUP BY retrieval_method ORDER BY count DESC`),
    ])
    return NextResponse.json({ totals: totals[0], feedback, models, retrieval })
  })
}
