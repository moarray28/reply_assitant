import { useEffect, useState } from 'react'

const emptyEntry = { category: '', title: '', content: '', changeReason: '' }

export default function KnowledgeForm({ brandName, entry, isSaving, onSave, onCancel }) {
  const [form, setForm] = useState(emptyEntry)

  useEffect(() => {
    setForm(entry ? { category: entry.category, title: entry.title, content: entry.content, changeReason: '' } : emptyEntry)
  }, [entry])

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }))

  const handleSubmit = (event) => {
    event.preventDefault()
    onSave(form)
  }

  return (
    <form onSubmit={handleSubmit} className="knowledge-form-panel panel">
      <div><h3 className="panel-title">{entry ? 'Edit policy' : 'Add a policy'}</h3><p className="panel-kicker">{entry ? 'Update the guidance agents can use.' : 'Create clear, brand-specific guidance.'}</p></div>
      <div className="form-stack">
        <div>
          <label htmlFor="knowledge-brand" className="field-label">Brand</label>
          <input id="knowledge-brand" value={brandName} readOnly className="dark-input" />
        </div>
        <div>
          <label htmlFor="knowledge-category" className="field-label">Category</label>
          <input id="knowledge-category" value={form.category} onChange={update('category')} required maxLength={100} placeholder="Damaged products" className="dark-input" />
        </div>
        <div>
          <label htmlFor="knowledge-title" className="field-label">Title</label>
          <input id="knowledge-title" value={form.title} onChange={update('title')} required maxLength={160} placeholder="Damaged product reporting window" className="dark-input" />
        </div>
        <div>
          <label htmlFor="knowledge-content" className="field-label">Policy details</label>
          <textarea id="knowledge-content" value={form.content} onChange={update('content')} required maxLength={5000} placeholder="Write the exact guidance agents should follow." className="dark-textarea" />
        </div>
        <div>
          <label htmlFor="knowledge-reason" className="field-label">Change note <span className="muted">(optional)</span></label>
          <input id="knowledge-reason" value={form.changeReason} onChange={update('changeReason')} maxLength={300} placeholder="Why is this policy changing?" className="dark-input" />
        </div>
        <div className="reply-actions">
          <button type="submit" disabled={isSaving} className="btn btn-primary">
            {isSaving ? 'Saving...' : entry ? 'Save Changes' : 'Save Policy'}
          </button>
          {entry && <button type="button" onClick={onCancel} className="btn btn-secondary">Cancel</button>}
        </div>
      </div>
    </form>
  )
}
