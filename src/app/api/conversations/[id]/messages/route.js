import { NextResponse } from 'next/server'
import { HttpError, readJson, requiredString, withAuth } from '../../../_lib/http'

export async function POST(request, { params }) {
  return withAuth(async ({ database, user }) => {
    const { id } = await params
    const body = await readJson(request)
    const content = requiredString(body.content, 'Final response')
    const idempotencyKey = requiredString(body.idempotencyKey, 'idempotencyKey', 64)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
      throw new HttpError(400, 'A valid approval idempotency key is required.')
    }
    const { rows: conversations } = await database.query('SELECT id FROM conversations WHERE id = $1', [id])
    const conversation = conversations[0]
    if (!conversation) throw new HttpError(404, 'Conversation not found.')

    const client = await database.connect()
    try {
      await client.query('BEGIN')
      const { rows } = await client.query(`
        INSERT INTO messages (conversation_id, sender, content, idempotency_key)
        VALUES ($1, 'agent', $2, $3)
        ON CONFLICT (idempotency_key) DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key
          WHERE messages.conversation_id = EXCLUDED.conversation_id
        RETURNING id, sender, content, created_at`, [id, content, idempotencyKey])
      if (!rows[0]) throw new HttpError(409, 'This approval key belongs to another conversation.')
      if (body.aiLogId) {
        const { rowCount } = await client.query(`UPDATE ai_logs
          SET agent_edited_response = $1,
              final_response = $2,
              approved_by_agent_id = $5,
              approved_at = NOW(),
              decision_trace = COALESCE(decision_trace, '{}'::jsonb) || jsonb_build_object(
                'humanReview', jsonb_build_object('status', 'approved_and_saved', 'agentId', $5, 'approvedAt', NOW())
              )
          WHERE id = $3 AND conversation_id = $4`,
        [content === body.originalAiResponse ? null : content, content, body.aiLogId, id, user.id])
        if (!rowCount) throw new HttpError(404, 'The linked AI draft was not found for this conversation.')
      }
      await client.query('COMMIT')
      return NextResponse.json({ message: rows[0] }, { status: 201 })
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally { client.release() }
  })
}
