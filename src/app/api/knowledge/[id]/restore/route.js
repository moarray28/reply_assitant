import { NextResponse } from 'next/server'
import { HttpError, readJson, requiredString, withAuth } from '../../../_lib/http'

export async function POST(request, { params }) {
  return withAuth(async ({ user, database }) => {
    const { id } = await params
    const body = await readJson(request)
    const brandId = requiredString(body.brandId, 'brandId', 200)
    const versionId = requiredString(body.versionId, 'versionId', 200)
    const changeReason = typeof body.changeReason === 'string' ? body.changeReason.trim().slice(0, 300) : 'Restored from history'
    const client = await database.connect()
    try {
      await client.query('BEGIN')
      const { rows: versions } = await client.query(`
        SELECT category, title, content FROM knowledge_entry_versions
        WHERE id = $1 AND entry_id = $2 AND brand_id = $3 FOR UPDATE`, [versionId, id, brandId])
      const version = versions[0]
      if (!version) throw new HttpError(404, 'Policy version not found for this brand.')

      const { rows: currentRows } = await client.query(`
        SELECT id, category, title, content FROM knowledge_entries
        WHERE brand_id = $1 AND id = $2 FOR UPDATE`, [brandId, id])
      if (currentRows[0]) await client.query(`
        INSERT INTO knowledge_entry_versions (entry_id, brand_id, action, category, title, content, change_reason, changed_by_agent_id)
        VALUES ($1, $2, 'updated', $3, $4, $5, 'Previous content before restore', $6)`,
      [currentRows[0].id, brandId, currentRows[0].category, currentRows[0].title, currentRows[0].content, user.id])

      const { rows } = currentRows[0]
        ? await client.query(`
            UPDATE knowledge_entries SET category = $1, title = $2, content = $3
            WHERE id = $4 AND brand_id = $5
            RETURNING id, brand_id AS "brandId", category, title, content, created_at, updated_at`,
          [version.category, version.title, version.content, id, brandId])
        : await client.query(`
            INSERT INTO knowledge_entries (id, brand_id, category, title, content)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (brand_id, category, title) DO UPDATE SET content = EXCLUDED.content
            RETURNING id, brand_id AS "brandId", category, title, content, created_at, updated_at`,
          [id, brandId, version.category, version.title, version.content])
      await client.query(`
        INSERT INTO knowledge_entry_versions (entry_id, brand_id, action, category, title, content, change_reason, changed_by_agent_id)
        VALUES ($1, $2, 'restored', $3, $4, $5, $6, $7)`,
      [rows[0].id, brandId, version.category, version.title, version.content, changeReason, user.id])
      await client.query('COMMIT')
      return NextResponse.json({ knowledge: rows[0] })
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      if (error.code === '23503') throw new HttpError(404, 'Brand not found.')
      throw error
    } finally { client.release() }
  })
}
