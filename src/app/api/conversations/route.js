import { NextResponse } from 'next/server'
import { HttpError, withAuth } from '../_lib/http'

export const dynamic = 'force-dynamic'

export async function GET(request) {
  return withAuth(async ({ database }) => {
    const params = new URL(request.url).searchParams
    const brandId = params.get('brandId')
    if (!brandId) throw new HttpError(400, 'brandId is required.')
    const query = (params.get('query') || '').trim().slice(0, 120)
    const status = params.get('status') || 'all'
    const priority = params.get('priority') || 'all'
    const page = Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1)
    const pageSize = 20
    if (!['all', 'open', 'pending', 'resolved'].includes(status)) throw new HttpError(400, 'Invalid conversation status.')
    if (!['all', 'normal', 'high', 'urgent'].includes(priority)) throw new HttpError(400, 'Invalid conversation priority.')
    const result = await database.query('SELECT id, name FROM brands WHERE id = $1', [brandId])
    if (!result.rowCount) throw new HttpError(404, 'Brand not found.')

    const values = [brandId, status, priority, `%${query}%`]
    const filterSql = `c.brand_id = $1
      AND ($2 = 'all' OR c.support_status = $2)
      AND ($3 = 'all' OR c.priority = $3)
      AND ($4 = '%%' OR cu.name ILIKE $4 OR cu.email ILIKE $4 OR c.order_id ILIKE $4
        OR EXISTS (SELECT 1 FROM messages sm WHERE sm.conversation_id = c.id AND sm.content ILIKE $4))`
    const offset = (page - 1) * pageSize
    const [{ rows }, { rows: countRows }, { rows: queueRows }] = await Promise.all([
      database.query(`
      SELECT c.id, c.brand_id AS "brandId", c.customer_id AS "customerId",
             cu.name AS "customerName", c.order_id AS "orderId",
             c.order_status AS "orderStatus", c.support_status AS status,
             c.priority, c.assigned_agent_id AS "assignedAgentId", owner.email AS "assignedAgentEmail",
             c.created_at AS "createdAt",
             CASE WHEN MIN(m.created_at) FILTER (WHERE m.sender = 'customer') IS NOT NULL
                        AND MIN(m.created_at) FILTER (WHERE m.sender = 'agent') IS NOT NULL
                  THEN GREATEST(0, EXTRACT(EPOCH FROM (
                    MIN(m.created_at) FILTER (WHERE m.sender = 'agent') -
                    MIN(m.created_at) FILTER (WHERE m.sender = 'customer')
                  ))::int)
                  ELSE NULL END AS "firstResponseSeconds",
             COALESCE(json_agg(json_build_object(
               'id', m.id, 'sender', m.sender, 'content', m.content, 'created_at', m.created_at
             ) ORDER BY m.created_at) FILTER (WHERE m.id IS NOT NULL), '[]') AS messages
      FROM conversations c
      JOIN customers cu ON cu.id = c.customer_id
      LEFT JOIN agents owner ON owner.id = c.assigned_agent_id
      LEFT JOIN messages m ON m.conversation_id = c.id
      WHERE ${filterSql}
      GROUP BY c.id, cu.name, owner.email
      ORDER BY CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END,
               c.created_at DESC
      LIMIT $5 OFFSET $6`, [...values, pageSize, offset]),
      database.query(`SELECT COUNT(*)::int AS total FROM conversations c JOIN customers cu ON cu.id = c.customer_id WHERE ${filterSql}`, values),
      database.query(`SELECT support_status AS status, COUNT(*)::int AS count FROM conversations WHERE brand_id = $1 GROUP BY support_status`, [brandId]),
    ])
    const total = countRows[0].total
    return NextResponse.json({
      conversations: rows,
      pagination: { page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) },
      queueCounts: Object.fromEntries(queueRows.map((row) => [row.status, row.count])),
    })
  })
}
