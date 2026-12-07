import bcrypt from 'bcryptjs'
import { NextResponse } from 'next/server'
import { HttpError, readJson, requiredString, withAdmin } from '../_lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withAdmin(async ({ database }) => {
    const [{ rows: agents }, { rows: auditLogs }] = await Promise.all([database.query(`
      SELECT id, email, role, active, created_at AS "createdAt"
      FROM agents ORDER BY created_at DESC`), database.query(`
      SELECT l.id, l.action, l.details, l.created_at AS "createdAt",
             actor.email AS "actorEmail", subject.email AS "subjectEmail"
      FROM agent_audit_logs l
      LEFT JOIN agents actor ON actor.id = l.actor_agent_id
      LEFT JOIN agents subject ON subject.id = l.subject_agent_id
      ORDER BY l.created_at DESC LIMIT 12`)
    ])
    return NextResponse.json({ agents, auditLogs })
  })
}

export async function POST(request) {
  return withAdmin(async ({ user, database }) => {
    const body = await readJson(request)
    const email = requiredString(body.email, 'Email', 320).toLowerCase()
    const password = requiredString(body.password, 'Password', 200)
    const role = body.role === 'admin' ? 'admin' : 'agent'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.')
    if (password.length < 12) throw new HttpError(400, 'Password must be at least 12 characters long.')

    const passwordHash = await bcrypt.hash(password, 12)
    const client = await database.connect()
    try {
      await client.query('BEGIN')
      const { rows } = await client.query(`
        INSERT INTO agents (email, password_hash, role)
        VALUES ($1, $2, $3)
        RETURNING id, email, role, active, created_at AS "createdAt"`, [email, passwordHash, role])
      await client.query(`
        INSERT INTO agent_audit_logs (actor_agent_id, subject_agent_id, action, details)
        VALUES ($1, $2, 'agent_created', jsonb_build_object('email', $3, 'role', $4))`,
      [user.id, rows[0].id, email, role])
      await client.query('COMMIT')
      return NextResponse.json({ agent: rows[0] }, { status: 201 })
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      if (error.code === '23505') throw new HttpError(409, 'An agent with that email already exists.')
      throw error
    } finally {
      client.release()
    }
  })
}
