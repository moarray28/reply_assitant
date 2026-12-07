import { NextResponse } from 'next/server'
import { HttpError, readJson, requiredString, withAuth } from '../../_lib/http'

export async function PUT(request, { params }) {
  return withAuth(async ({ user, database }) => {
    const { id } = await params
    const body = await readJson(request)
    const brandId = requiredString(body.brandId, 'brandId', 200)
    const category = requiredString(body.category, 'category', 100)
    const title = requiredString(body.title, 'title', 200)
    const content = requiredString(body.content, 'content', 5000)
    const changeReason = typeof body.changeReason === 'string' ? body.changeReason.trim().slice(0, 300) : 'Updated policy'
    const client = await database.connect()
    try {
      await client.query('BEGIN')
      const { rows: previousRows } = await client.query(`
        SELECT category, title, content FROM knowledge_entries WHERE id = $1 AND brand_id = $2 FOR UPDATE`, [id, brandId])
      if (!previousRows[0]) throw new HttpError(404, 'Knowledge entry not found for this brand.')
      await client.query(`INSERT INTO knowledge_entry_versions (entry_id, brand_id, action, category, title, content, change_reason, changed_by_agent_id)
        VALUES ($1, $2, 'updated', $3, $4, $5, 'Previous content before edit', $6)`,
      [id, brandId, previousRows[0].category, previousRows[0].title, previousRows[0].content, user.id])
      const { rows } = await client.query(`
      UPDATE knowledge_entries SET category = $1, title = $2, content = $3
      WHERE id = $4 AND brand_id = $5
      RETURNING id, brand_id AS "brandId", category, title, content, created_at, updated_at`,
    [category, title, content, id, brandId])
      if (!rows[0]) throw new HttpError(404, 'Knowledge entry not found for this brand.')
      await client.query(`INSERT INTO knowledge_entry_versions (entry_id, brand_id, action, category, title, content, change_reason, changed_by_agent_id)
        VALUES ($1, $2, 'updated', $3, $4, $5, $6, $7)`, [id, brandId, category, title, content, changeReason, user.id])
      await client.query('COMMIT')
      return NextResponse.json({ knowledge: rows[0] })
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      if (error.code === '23505') throw new HttpError(409, 'A policy with this category and title already exists for the brand.')
      throw error
    } finally { client.release() }
  })
}

export async function DELETE(request, { params }) {
  return withAuth(async ({ user, database }) => {
    const { id } = await params
    const brandId = new URL(request.url).searchParams.get('brandId')
    if (!brandId) throw new HttpError(400, 'brandId is required.')
    const client = await database.connect()
    try {
      await client.query('BEGIN')
      const { rows } = await client.query('DELETE FROM knowledge_entries WHERE id = $1 AND brand_id = $2 RETURNING category, title, content', [id, brandId])
      if (!rows[0]) throw new HttpError(404, 'Knowledge entry not found for this brand.')
      await client.query(`INSERT INTO knowledge_entry_versions (entry_id, brand_id, action, category, title, content, change_reason, changed_by_agent_id)
        VALUES ($1, $2, 'deleted', $3, $4, $5, 'Deleted policy', $6)`, [id, brandId, rows[0].category, rows[0].title, rows[0].content, user.id])
      await client.query('COMMIT')
      return new NextResponse(null, { status: 204 })
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally { client.release() }
  })
}
