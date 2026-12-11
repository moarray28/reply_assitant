import { jwtVerify } from 'jose'
import { NextResponse } from 'next/server'

async function readSession(request) {
  const token = request.cookies.get('cx_session')?.value
  const secret = process.env.SESSION_SECRET
  if (!token || !secret || secret.length < 32 || secret.startsWith('replace-')) return null
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ['HS256'] })
    if (!payload.sub || !payload.email || !['admin', 'agent'].includes(payload.role)) return null
    return { id: payload.sub, email: payload.email, role: payload.role }
  } catch {
    return null
  }
}

export async function proxy(request) {
  const { pathname } = request.nextUrl
  const session = await readSession(request)
  // The root route is public and renders the landing page for signed-out
  // visitors; the page itself renders the inbox when a valid session exists.
  const protectedPath = pathname.startsWith('/knowledge') || pathname.startsWith('/agents') || pathname.startsWith('/insights')
  if (!session && protectedPath) return NextResponse.redirect(new URL('/login', request.url))
  if (session && pathname === '/login') return NextResponse.redirect(new URL('/', request.url))
  if (session?.role !== 'admin' && pathname.startsWith('/agents')) return NextResponse.redirect(new URL('/', request.url))
  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
