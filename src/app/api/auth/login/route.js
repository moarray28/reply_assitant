import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createSession } from '@/lib/auth'
import { getPool } from '@/lib/db'
import { consumeRateLimit } from '@/lib/rate-limit'
import { HttpError, readJson, requiredString } from '../../_lib/http'

export async function POST(request) {
  const requestId = randomUUID()
  try {
    const body = await readJson(request)
    const email = requiredString(body.email, 'Email', 320).toLowerCase()
    const password = requiredString(body.password, 'Password', 200)
    const database = getPool()
    if (!(await consumeRateLimit(database, 'login', email, { limit: 10, windowSeconds: 900 }))) {
      throw new HttpError(429, 'Too many sign-in attempts. Wait 15 minutes and try again.')
    }
    const { rows } = await database.query(
      'SELECT id, email, password_hash, role FROM agents WHERE email = $1 AND active = TRUE', [email],
    )
    const agent = rows[0]
    if (!agent || !(await bcrypt.compare(password, agent.password_hash))) {
      throw new HttpError(401, 'Email or password is incorrect.')
    }
    await createSession(agent)
    return NextResponse.json({ user: { id: agent.id, email: agent.email, role: agent.role }, requestId }, { headers: { 'X-Request-ID': requestId } })
  } catch (error) {
    if (!(error instanceof HttpError)) console.error({ requestId, errorCode: error.code || 'INTERNAL_ERROR' })
    const databaseUnavailable = ['ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET'].includes(error.code)
    const agentsTableMissing = error.code === '42P01'
    const message = error instanceof HttpError
      ? error.message
      : agentsTableMissing
        ? 'A required database table is missing. Run the current supabase/schema.sql in the Supabase SQL Editor, then bootstrap the first admin if needed.'
        : databaseUnavailable
          ? 'The app cannot reach PostgreSQL. Check DATABASE_URL in .env.local and restart Next.js.'
          : error.code === 'XX000'
            ? 'PostgreSQL returned an internal error. Check /api/health and verify the database connection details and schema.'
          : 'Unable to sign in.'
    return NextResponse.json({ error: message, requestId }, {
      status: error instanceof HttpError ? error.status : (agentsTableMissing || databaseUnavailable ? 503 : 500),
      headers: { 'X-Request-ID': requestId },
    })
  }
}
