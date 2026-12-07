import { NextResponse } from 'next/server'
import { withAuth } from '../../_lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withAuth(async ({ user, database }) => {
    const { rows } = user.role === 'admin'
      ? await database.query(`SELECT id, email FROM agents WHERE active = TRUE ORDER BY email`)
      : await database.query(`SELECT id, email FROM agents WHERE id = $1 AND active = TRUE`, [user.id])
    return NextResponse.json({ agents: rows })
  })
}
