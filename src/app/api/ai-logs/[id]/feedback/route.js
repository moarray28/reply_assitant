import { NextResponse } from 'next/server'
import { HttpError, readJson, withAuth } from '../../../_lib/http'

export async function POST(request, { params }) {
  return withAuth(async ({ user, database }) => {
    const { id } = await params
    const body = await readJson(request)
    if (!['accepted', 'edited', 'rejected'].includes(body.feedback)) {
      throw new HttpError(400, 'Feedback must be accepted, edited, or rejected.')
    }
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : null
    const { rowCount } = await database.query(`
      UPDATE ai_logs SET agent_feedback = $1, feedback_note = $2, feedback_agent_id = $3, feedback_at = NOW()
      WHERE id = $4`, [body.feedback, note, user.id, id])
    if (!rowCount) throw new HttpError(404, 'AI draft was not found.')
    return NextResponse.json({ saved: true })
  })
}
