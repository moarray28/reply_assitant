import { NextResponse } from 'next/server'
import { HttpError, readJson, withAdmin } from '../../_lib/http'

export async function PATCH(request, { params }) {
  return withAdmin(async ({ user, database }) => {
    const { id } = await params
    const body = await readJson(request)
    const hasRole = Object.hasOwn(body, 'role')
    const hasActive = Object.hasOwn(body, 'active')
    if (hasRole === hasActive) throw new HttpError(400, 'Update either role or active status in a single request.')
    if (hasRole && !['admin', 'agent'].includes(body.role)) throw new HttpError(400, 'Role must be admin or agent.')
    if (hasActive && typeof body.active !== 'boolean') throw new HttpError(400, 'Active status must be true or false.')
    if (id === user.id && (body.role === 'agent' || body.active === false)) {
      throw new HttpError(400, 'You cannot remove your own administrator access.')
    }

    const client = await database.connect()
    try {
      await client.query('BEGIN')
      await client.query('SELECT pg_advisory_xact_lock(734521031)')
      const currentResult = await client.query(
        'SELECT id, email, role, active FROM agents WHERE id = $1 FOR UPDATE', [id],
      )
      const current = currentResult.rows[0]
      if (!current) throw new HttpError(404, 'Agent not found.')
      if ((hasRole && body.role === current.role) || (hasActive && body.active === current.active)) {
        throw new HttpError(400, 'Choose a different role or account status.')
      }

      const nextRole = hasRole ? body.role : current.role
      const nextActive = hasActive ? body.active : current.active
      const isLosingAdmin = current.role === 'admin' && current.active && (nextRole !== 'admin' || !nextActive)
      if (isLosingAdmin) {
        const { rows: admins } = await client.query(
          `SELECT COUNT(*)::int AS count FROM agents WHERE role = 'admin' AND active = TRUE AND id <> $1`, [id],
        )
        if (admins[0].count < 1) throw new HttpError(409, 'Keep at least one active administrator in the workspace.')
      }

      const { rows } = await client.query(`
        UPDATE agents SET role = $2, active = $3
        WHERE id = $1
        RETURNING id, email, role, active, created_at AS "createdAt"`, [id, nextRole, nextActive])
      const action = hasRole && nextRole !== current.role
        ? 'role_changed'
        : nextActive ? 'agent_activated' : 'agent_deactivated'
      await client.query(`
        INSERT INTO agent_audit_logs (actor_agent_id, subject_agent_id, action, details)
        VALUES ($1, $2, $3, jsonb_build_object('previousRole', $4, 'role', $5, 'previousActive', $6, 'active', $7))`,
      [user.id, id, action, current.role, nextRole, current.active, nextActive])
      await client.query('COMMIT')
      return NextResponse.json({ agent: rows[0] })
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release()
    }
  })
}
