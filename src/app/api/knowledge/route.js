import { NextResponse } from 'next/server'
import { HttpError, readJson, requiredString, withAuth } from '../_lib/http'
import { encodeCsvCell, parseCsv } from '@/lib/csv'

export const dynamic = 'force-dynamic'

export async function GET(request) {
  return withAuth(async ({ database }) => {
    const params = new URL(request.url).searchParams
    const brandId = params.get('brandId')
    if (!brandId) throw new HttpError(400, 'brandId is required.')
    if (params.get('format') === 'csv') {
      const { rows } = await database.query(`SELECT category, title, content FROM knowledge_entries WHERE brand_id = $1 ORDER BY category, title`, [brandId])
      const csv = ['category,title,content', ...rows.map((row) => [row.category, row.title, row.content].map(encodeCsvCell).join(','))].join('\r\n')
      return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="knowledge.csv"' } })
    }
    const { rows } = await database.query(`
      SELECT id, brand_id AS "brandId", category, title, content,
             created_at, updated_at
      FROM knowledge_entries WHERE brand_id = $1 ORDER BY category`, [brandId])
    const { rows: versions } = await database.query(`
      SELECT v.id, v.entry_id AS "entryId", v.action, v.category, v.title, v.content,
             v.change_reason AS "changeReason", v.created_at AS "createdAt", a.email AS "changedBy"
      FROM knowledge_entry_versions v LEFT JOIN agents a ON a.id = v.changed_by_agent_id
      WHERE v.brand_id = $1 ORDER BY v.created_at DESC LIMIT 25`, [brandId])
    return NextResponse.json({ knowledge: rows, versions })
  })
}

export async function POST(request) {
  return withAuth(async ({ user, database }) => {
    const body = await readJson(request)
    const brandId = requiredString(body.brandId, 'brandId', 200)
    if (body.csv !== undefined) {
      let parsed
      try { parsed = parseCsv(requiredString(body.csv, 'CSV', 1_000_000)) }
      catch (error) { throw new HttpError(400, error.message) }
      if (!parsed.length || parsed.length > 500) throw new HttpError(400, 'CSV must contain between 1 and 500 policy rows.')
      const invalidRows = parsed.filter((row) => !row.category || !row.title || !row.content || row.category.length > 100 || row.title.length > 200 || row.content.length > 5000)
        .map(({ rowNumber }) => rowNumber)
      const duplicateKeys = new Set()
      const duplicates = parsed.filter((row) => {
        const key = `${row.category.toLowerCase()}\u0000${row.title.toLowerCase()}`
        if (duplicateKeys.has(key)) return true
        duplicateKeys.add(key)
        return false
      }).map(({ rowNumber }) => rowNumber)
      return NextResponse.json({
        preview: true,
        total: parsed.length,
        invalidRows,
        duplicateRows: duplicates,
        rows: parsed.map(({ rowNumber, category, title, content }) => ({ rowNumber, category, title, content })),
      })
    }
    if (body.rows !== undefined) {
      if (!Array.isArray(body.rows) || body.rows.length < 1 || body.rows.length > 500) throw new HttpError(400, 'Import must contain between 1 and 500 policy rows.')
      const reason = typeof body.changeReason === 'string' ? body.changeReason.trim().slice(0, 300) : 'CSV import'
      const client = await database.connect()
      try {
        await client.query('BEGIN')
        for (const row of body.rows) {
          if (!row || typeof row !== 'object' || Array.isArray(row)) throw new HttpError(400, 'Every imported row must be an object with category, title, and content.')
          const category = requiredString(row.category, 'category', 100)
          const title = requiredString(row.title, 'title', 200)
          const content = requiredString(row.content, 'content', 5000)
          const { rows: previousRows } = await client.query(`
            SELECT id, category, title, content FROM knowledge_entries
            WHERE brand_id = $1 AND category = $2 AND title = $3 FOR UPDATE`, [brandId, category, title])
          if (previousRows[0]) await client.query(`
            INSERT INTO knowledge_entry_versions (entry_id, brand_id, action, category, title, content, change_reason, changed_by_agent_id)
            VALUES ($1, $2, 'updated', $3, $4, $5, 'Previous content before CSV import', $6)`,
          [previousRows[0].id, brandId, previousRows[0].category, previousRows[0].title, previousRows[0].content, user.id])
          const { rows } = await client.query(`
            INSERT INTO knowledge_entries (brand_id, category, title, content)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (brand_id, category, title) DO UPDATE SET content = EXCLUDED.content
            RETURNING id, brand_id, category, title, content`, [brandId, category, title, content])
          await client.query(`
            INSERT INTO knowledge_entry_versions (entry_id, brand_id, action, category, title, content, change_reason, changed_by_agent_id)
            VALUES ($1, $2, 'imported', $3, $4, $5, $6, $7)`,
          [rows[0].id, brandId, category, title, content, reason, user.id])
        }
        await client.query('COMMIT')
        return NextResponse.json({ imported: body.rows.length })
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {})
        if (error.code === '23503') throw new HttpError(404, 'Brand not found.')
        throw error
      } finally { client.release() }
    }
    const category = requiredString(body.category, 'category', 100)
    const title = requiredString(body.title, 'title', 200)
    const content = requiredString(body.content, 'content', 5000)
    const changeReason = typeof body.changeReason === 'string' ? body.changeReason.trim().slice(0, 300) : 'Created policy'
    const client = await database.connect()
    try {
      await client.query('BEGIN')
      const { rows } = await client.query(`
      INSERT INTO knowledge_entries (brand_id, category, title, content)
      VALUES ($1, $2, $3, $4)
      RETURNING id, brand_id AS "brandId", category, title, content, created_at, updated_at`,
    [brandId, category, title, content])
      await client.query(`INSERT INTO knowledge_entry_versions (entry_id, brand_id, action, category, title, content, change_reason, changed_by_agent_id)
        VALUES ($1, $2, 'created', $3, $4, $5, $6, $7)`, [rows[0].id, brandId, category, title, content, changeReason, user.id])
      await client.query('COMMIT')
      return NextResponse.json({ knowledge: rows[0] }, { status: 201 })
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      if (error.code === '23505') throw new HttpError(409, 'A policy with this category and title already exists for the brand.')
      throw error
    } finally { client.release() }
  })
}
