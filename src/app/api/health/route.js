import { NextResponse } from 'next/server'
import { getPool } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  let agentService = 'unavailable'
  let openRouterConfigured = false
  const agentServiceConfigured = Boolean(process.env.AGENT_SERVICE_URL && process.env.AGENT_SERVICE_TOKEN && !process.env.AGENT_SERVICE_TOKEN.startsWith('replace-'))
  if (agentServiceConfigured) {
    try {
      const response = await fetch(new URL('/health', process.env.AGENT_SERVICE_URL), { signal: AbortSignal.timeout(2500), cache: 'no-store' })
      const agentHealth = await response.json().catch(() => null)
      agentService = response.ok ? 'ok' : 'degraded'
      openRouterConfigured = Boolean(agentHealth?.openRouterConfigured)
    } catch { agentService = 'unreachable' }
  } else {
    agentService = 'not_configured'
  }
  try {
    const { rows } = await getPool().query(`
      SELECT required.name, to_regclass('public.' || required.name) IS NOT NULL AS present
      FROM unnest(ARRAY[
        'agents', 'brands', 'knowledge_entries', 'knowledge_entry_versions',
        'customers', 'conversations', 'conversation_assignment_logs',
        'messages', 'ai_logs', 'agent_audit_logs', 'rate_limit_buckets'
      ]) AS required(name)`)
    const missingTables = rows.filter((row) => !row.present).map((row) => row.name)
    const ready = missingTables.length === 0
    return NextResponse.json({
      status: ready ? 'ok' : 'degraded',
      database: 'connected',
      missingTables,
      agentService,
      openRouterConfigured,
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
