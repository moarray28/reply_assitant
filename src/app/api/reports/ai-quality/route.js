import { NextResponse } from 'next/server'
import { withAuth } from '../../_lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withAuth(async ({ database }) => {
    const [{ rows: totals }, { rows: feedback }, { rows: models }] = await Promise.all([
      database.query(`SELECT COUNT(*)::int AS "totalDrafts",
        COUNT(*) FILTER (WHERE provider_error IS NOT NULL)::int AS "providerErrors",
        ROUND(AVG(latency_ms))::int AS "averageLatencyMs",
        SUM(prompt_tokens)::int AS "promptTokens", SUM(completion_tokens)::int AS "completionTokens",
        COALESCE(SUM(estimated_cost_usd), 0)::float8 AS "estimatedCostUsd",
        COUNT(estimated_cost_usd)::int AS "pricedDrafts"
        FROM ai_logs`),
      database.query(`SELECT agent_feedback AS feedback, COUNT(*)::int AS count
        FROM ai_logs WHERE agent_feedback IS NOT NULL GROUP BY agent_feedback`),
      database.query(`SELECT model, COUNT(*)::int AS count, ROUND(AVG(latency_ms))::int AS "averageLatencyMs",
        SUM(prompt_tokens)::int AS "promptTokens", SUM(completion_tokens)::int AS "completionTokens",
        COALESCE(SUM(estimated_cost_usd), 0)::float8 AS "estimatedCostUsd",
        COUNT(estimated_cost_usd)::int AS "pricedDrafts"
        FROM ai_logs WHERE model IS NOT NULL GROUP BY model ORDER BY count DESC LIMIT 10`),
    ])
    return NextResponse.json({ totals: totals[0], feedback, models })
  })
}
