import { NextResponse } from 'next/server'
import { getPool } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  let agentService = 'unavailable'
  let openRouterConfigured = false
  let agentServiceError = null
  const agentServiceConfigured = Boolean(process.env.AGENT_SERVICE_URL && process.env.AGENT_SERVICE_TOKEN && !process.env.AGENT_SERVICE_TOKEN.startsWith('replace-'))
  if (agentServiceConfigured) {
    try {
      const response = await fetch(new URL('/health', process.env.AGENT_SERVICE_URL), { signal: AbortSignal.timeout(2500), cache: 'no-store' })
      const agentHealth = await response.json().catch(() => null)
      agentService = response.ok ? 'ok' : 'degraded'
      openRouterConfigured = Boolean(agentHealth?.openRouterConfigured)
    } catch (error) {
      agentService = 'unreachable'
      agentServiceError = error.name === 'TimeoutError' ? 'timeout' : 'connection_failed'
    }
  } else {
    agentService = 'not_configured'
  }
  try {
    const { rows } = await getPool().query(`
      SELECT required.name, to_regclass('public.' || required.name) IS NOT NULL AS present
      FROM unnest(ARRAY[
        'agents', 'brands', 'knowledge_entries', 'knowledge_entry_versions',
        'knowledge_entry_embeddings',
        'customers', 'conversations', 'conversation_assignment_logs',
        'messages', 'ai_logs', 'agent_audit_logs', 'rate_limit_buckets'
      ]) AS required(name)`)
    const missingTables = rows.filter((row) => !row.present).map((row) => row.name)
    const expectedColumns = {
      knowledge_entries: ['updated_at'],
      ai_logs: ['model', 'latency_ms', 'prompt_tokens', 'completion_tokens', 'provider_error', 'estimated_cost_usd', 'decision_trace', 'output_format', 'retrieval_method', 'agent_feedback', 'feedback_note', 'feedback_agent_id', 'feedback_at', 'approved_by_agent_id', 'approved_at'],
    }
    const columnResult = await getPool().query(`
      SELECT table_name, column_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY($1::text[])`, [Object.keys(expectedColumns)])
    const availableColumns = new Set(columnResult.rows.map((row) => `${row.table_name}.${row.column_name}`))
    const missingColumns = Object.entries(expectedColumns).flatMap(([table, columns]) =>
      columns.filter((column) => !availableColumns.has(`${table}.${column}`)).map((column) => `${table}.${column}`),
    )
    const ready = missingTables.length === 0 && missingColumns.length === 0
    return NextResponse.json({
      status: ready ? 'ok' : 'degraded',
      database: 'connected',
      missingTables,
      missingColumns,
      agentService,
      openRouterConfigured,
      agentServiceError,
    }, { status: ready && agentService !== 'unreachable' && agentService !== 'degraded' ? 200 : 503 })
  } catch (error) {
    return NextResponse.json({
      status: 'degraded',
      database: 'unavailable',
      databaseErrorCode: typeof error.code === 'string' ? error.code : 'UNKNOWN',
      agentService,
    }, { status: 503 })
  }
}
