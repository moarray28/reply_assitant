import { NextResponse } from 'next/server'
import { withAuth } from '../_lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withAuth(async ({ database }) => {
    const { rows } = await database.query('SELECT id, name FROM brands ORDER BY name')
    return NextResponse.json({ brands: rows })
  })
}
