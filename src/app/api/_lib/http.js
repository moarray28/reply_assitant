import { NextResponse } from 'next/server'
import { randomUUID } from 'node:crypto'
import { getPool } from '@/lib/db'
import { getSession } from '@/lib/auth'

export class HttpError extends Error {
  constructor(status, message, details = {}) {
    super(message)
    this.status = status
    this.details = details
  }
}

export async function withAuth(handler) {
  const requestId = randomUUID()
  try {
    const session = await getSession()
    if (!session) throw new HttpError(401, 'Sign in to use the application.')
    const database = getPool()
    const { rows } = await database.query(
      'SELECT id, email, role FROM agents WHERE id = $1 AND active = TRUE', [session.id],
    )
    const user = rows[0]
    if (!user) throw new HttpError(401, 'This account is inactive. Ask an administrator for access.')
    const response = await handler({ user, database })
    response.headers.set('X-Request-ID', requestId)
    return response
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500
    const message = error instanceof HttpError ? error.message : 'The request could not be completed. Please try again.'
    if (status === 500) console.error({
      requestId,
      errorCode: error.code || 'INTERNAL_ERROR',
      errorMessage: typeof error.message === 'string' ? error.message.slice(0, 300) : 'Unknown error',
    })
    return NextResponse.json({ error: message, requestId, ...(error.details || {}) }, { status, headers: { 'X-Request-ID': requestId } })
  }
}

export async function withAdmin(handler) {
  return withAuth(async (context) => {
    if (context.user.role !== 'admin') throw new HttpError(403, 'Administrator access is required.')
    return handler(context)
  })
}

export async function readJson(request) {
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'A JSON object is required.')
  return body
}

export function requiredString(value, name, maxLength = 8000) {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new HttpError(400, `${name} must be a non-empty string under ${maxLength} characters.`)
  }
  return value.trim()
}

