import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'

export const SESSION_COOKIE = 'cx_session'
const SESSION_HOURS = 12

function secretKey() {
  const value = process.env.SESSION_SECRET
  if (!value || value.length < 32 || value.startsWith('replace-')) {
    throw new Error('Set SESSION_SECRET to a unique random value of at least 32 characters.')
  }
  return new TextEncoder().encode(value)
}

export async function createSession(agent) {
  const token = await new SignJWT({ email: agent.email, role: agent.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(agent.id))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secretKey())
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_HOURS * 60 * 60,
  })
}

export async function clearSession() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
}

export async function getSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] })
    if (!payload.sub || !payload.email || !['admin', 'agent'].includes(payload.role)) return null
    return { id: payload.sub, email: payload.email, role: payload.role }
  } catch {
    return null
  }
}

