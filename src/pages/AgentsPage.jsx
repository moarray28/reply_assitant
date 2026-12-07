'use client'

import { useEffect, useState } from 'react'

export default function AgentsPage({ currentUserId }) {
  const [agents, setAgents] = useState([])
  const [auditLogs, setAuditLogs] = useState([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('agent')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const loadAgents = async () => {
    const response = await fetch('/api/agents', { cache: 'no-store' })
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.error || 'Unable to load agents.')
    setAgents(payload.agents)
    setAuditLogs(payload.auditLogs || [])
  }

  useEffect(() => { loadAgents().catch((loadError) => setError(loadError.message)) }, [])

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsSaving(true)
    try {
      const response = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, role }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Unable to create agent.')
      setAgents((current) => [payload.agent, ...current])
      setEmail('')
      setPassword('')
      setRole('agent')
      setNotice('Agent account created.')
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  const updateAgent = async (agent, changes) => {
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/agents/${agent.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Unable to update this account.')
      setAgents((current) => current.map((item) => item.id === agent.id ? payload.agent : item))
      setNotice('Team access updated and recorded in the audit trail.')
      await loadAgents()
    } catch (updateError) {
      setError(updateError.message)
    }
  }

  return (
    <div>
      <div className="page-heading"><div><p className="eyebrow">Workspace settings · People</p><h1 className="page-title">Team access</h1><p className="page-subtitle">Provision app-managed accounts for your support workspace.</p></div><span className="pill">Admin controls</span></div>
      <div className="agent-create-grid">
        <form onSubmit={handleSubmit} className="panel" style={{ padding: 19 }}>
          <div><h2 className="panel-title">Invite an agent</h2><p className="panel-kicker">Create credentials and choose their workspace role.</p></div>
          <div className="form-stack">
          <label><span className="field-label">Email address</span>
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="agent@example.com" className="dark-input" />
          </label>
          <label><span className="field-label">Temporary password <span className="muted">(12+ characters)</span></span>
            <input type="password" minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} className="dark-input" />
          </label>
          <label><span className="field-label">Role</span>
            <select value={role} onChange={(event) => setRole(event.target.value)} className="dark-select">
              <option value="agent">Agent</option>
              <option value="admin">Administrator</option>
            </select>
          </label>
          {error && <p role="alert" className="notice">{error}</p>}
          {notice && <p role="status" className="notice notice-success">{notice}</p>}
          <button disabled={isSaving} className="btn btn-primary" style={{ width: '100%' }}>
            {isSaving ? 'Creating...' : 'Create account'}
          </button></div>
        </form>
        <section className="agents-list-panel panel">
          <div className="reply-header"><div><h2 className="panel-title">Workspace members</h2><p className="panel-kicker">Accounts with access to this support workspace</p></div><span className="pill">{agents.length} members</span></div>
          <ul style={{ padding: 0, margin: '14px 0 0', listStyle: 'none' }}>
            {agents.map((agent) => (
              <li key={agent.id} className="agent-row" style={{ flexWrap: 'wrap' }}>
                <span className="agent-identity"><span className="avatar" style={{ opacity: agent.active ? 1 : .45 }}>{agent.email.slice(0,1).toUpperCase()}</span><span><span style={{ color: '#dad6e4', fontSize: 12, overflowWrap: 'anywhere' }}>{agent.email}</span><span className="profile-role" style={{ display: 'block' }}>{agent.active ? 'Active' : 'Inactive'}{agent.id === currentUserId ? ' · You' : ''}</span></span></span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <select aria-label={`Role for ${agent.email}`} value={agent.role} disabled={agent.id === currentUserId} onChange={(event) => updateAgent(agent, { role: event.target.value })} className="dark-select" style={{ width: 115, minHeight: 32, padding: '5px 8px' }}>
                    <option value="agent">Agent</option><option value="admin">Admin</option>
                  </select>
                  <button type="button" disabled={agent.id === currentUserId} onClick={() => updateAgent(agent, { active: !agent.active })} className={`btn ${agent.active ? 'btn-danger' : 'btn-secondary'}`} style={{ minHeight: 32, padding: '5px 9px' }}>
                    {agent.active ? 'Deactivate' : 'Reactivate'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {agents.length === 0 && <p className="empty-state">No agent accounts have been created yet.</p>}
        </section>
      </div>
      <section className="panel" style={{ marginTop: 17, padding: 18 }}>
        <div className="reply-header"><div><h2 className="panel-title">Recent access changes</h2><p className="panel-kicker">An audit trail of account creation and access updates.</p></div><span className="pill">Last {auditLogs.length}</span></div>
        {auditLogs.length ? <div style={{ marginTop: 10 }}>{auditLogs.map((entry) => <div key={entry.id} className="agent-row"><span style={{ color: '#bdb7c9', fontSize: 11 }}><strong style={{ color: '#e0d5f4', textTransform: 'capitalize' }}>{entry.action.replaceAll('_', ' ')}</strong> · {entry.subjectEmail || 'Removed account'} <span className="muted">by {entry.actorEmail || 'Former admin'}</span></span><time className="muted" style={{ fontSize: 10 }}>{new Date(entry.createdAt).toLocaleString()}</time></div>)}</div> : <p className="empty-state" style={{ marginTop: 13 }}>Team changes will appear here.</p>}
      </section>
    </div>
  )
}
