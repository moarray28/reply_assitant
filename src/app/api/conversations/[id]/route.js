import { NextResponse } from 'next/server'
import { HttpError, readJson, withAuth } from '../../_lib/http'

export async function GET(_request, { params }) {
  return withAuth(async ({ database }) => {
    const { id } = await params
    const { rows } = await database.query(`
      SELECT l.id, l.created_at AS "createdAt", actor.email AS "actorEmail",
             previous.email AS "previousAgentEmail", next.email AS "newAgentEmail"
      FROM conversation_assignment_logs l
      LEFT JOIN agents actor ON actor.id = l.actor_agent_id
      LEFT JOIN agents previous ON previous.id = l.previous_agent_id
      LEFT JOIN agents next ON next.id = l.new_agent_id
      WHERE l.conversation_id = $1 ORDER BY l.created_at DESC LIMIT 20`, [id])
    return NextResponse.json({ assignmentHistory: rows })
  })
}

export async function PATCH(request, { params }) {
  return withAuth(async ({ user, database }) => {
    const { id } = await params
    const body = await readJson(request)
    const allowed = ['status', 'priority', 'assignedAgentId']
    if (!Object.keys(body).length || Object.keys(body).some((key) => !allowed.includes(key))) {
      throw new HttpError(400, 'Provide status, priority, and/or the assigned agent.')
    }
    if (body.status !== undefined && !['open', 'pending', 'resolved'].includes(body.status)) {
      throw new HttpError(400, 'Status must be open, pending, or resolved.')
    }
    if (body.priority !== undefined && !['normal', 'high', 'urgent'].includes(body.priority)) {
      throw new HttpError(400, 'Priority must be normal, high, or urgent.')
    }
    if (body.assignedAgentId !== undefined && body.assignedAgentId !== null) {
      if (user.role !== 'admin' && body.assignedAgentId !== user.id) {
        throw new HttpError(403, 'Agents can assign conversations to themselves or leave them unassigned.')
      }
      const { rowCount } = await database.query('SELECT id FROM agents WHERE id = $1 AND active = TRUE', [body.assignedAgentId])
      if (!rowCount) throw new HttpError(400, 'Choose an active agent.')
    }

    const client = await database.connect()
    try {
      await client.query('BEGIN')
      const { rows: existingRows } = await client.query(
        'SELECT id, assigned_agent_id FROM conversations WHERE id = $1 FOR UPDATE', [id],
      )
      const current = existingRows[0]
      if (!current) throw new HttpError(404, 'Conversation not found.')

      const assignments = []
      const values = [id]
      const fields = { status: 'support_status', priority: 'priority', assignedAgentId: 'assigned_agent_id' }
      for (const key of allowed) {
        if (Object.hasOwn(body, key)) {
          values.push(body[key])
          assignments.push(`${fields[key]} = $${values.length}`)
        }
      }
      const { rows } = await client.query(`
        UPDATE conversations SET ${assignments.join(', ')}
        WHERE id = $1
        RETURNING id, support_status AS status, priority, assigned_agent_id AS "assignedAgentId"`, values)

      if (Object.hasOwn(body, 'assignedAgentId') && current.assigned_agent_id !== body.assignedAgentId) {
        await client.query(`
          INSERT INTO conversation_assignment_logs (conversation_id, actor_agent_id, previous_agent_id, new_agent_id)
          VALUES ($1, $2, $3, $4)`, [id, user.id, current.assigned_agent_id, body.assignedAgentId])
      }
      await client.query('COMMIT')
      return NextResponse.json({ conversation: rows[0] })
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release()
    }
  })
}
