'use client'

import { useEffect, useState } from 'react'
import KnowledgeForm from '../components/KnowledgeForm'
import KnowledgeList from '../components/KnowledgeList'
import { commitKnowledgeImport, createKnowledge, deleteKnowledge, exportKnowledge, fetchBrands, fetchKnowledge, fetchKnowledgeImpact, previewKnowledgeImport, restoreKnowledgeVersion, updateKnowledge } from '../lib/api'

export default function KnowledgePage() {
  const [brands, setBrands] = useState([])
  const [selectedBrandId, setSelectedBrandId] = useState('')
  const [items, setItems] = useState([])
  const [versions, setVersions] = useState([])
  const [retrievalPreview, setRetrievalPreview] = useState(null)
  const [csvText, setCsvText] = useState('')
  const [csvPreview, setCsvPreview] = useState(null)
  const [isImporting, setIsImporting] = useState(false)
  const [editingEntry, setEditingEntry] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    fetchBrands()
      .then(({ brands: results }) => {
        if (!active) return
        setBrands(results)
        setSelectedBrandId((current) => current || results[0]?.id || '')
      })
      .catch((requestError) => {
        if (active) setError(`Unable to load brands: ${requestError.message}`)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedBrandId) return undefined
    let active = true
    setEditingEntry(null)
    setError('')
    fetchKnowledge(selectedBrandId)
      .then(({ knowledge, versions: history }) => {
        if (active) { setItems(knowledge); setVersions(history || []) }
      })
      .catch((requestError) => {
        if (active) {
          setItems([])
          setVersions([])
          setError(`Unable to load knowledge entries: ${requestError.message}`)
        }
      })
    return () => { active = false }
  }, [selectedBrandId])

  useEffect(() => {
    if (!selectedBrandId) return undefined
    let active = true
    fetchKnowledgeImpact(selectedBrandId).then(({ preview }) => { if (active) setRetrievalPreview(preview) }).catch(() => { if (active) setRetrievalPreview(null) })
    return () => { active = false }
  }, [selectedBrandId, items])

  const brand = brands.find((item) => item.id === selectedBrandId)

  const handlePreviewImport = async () => {
    setError(''); setNotice(''); setCsvPreview(null)
    try {
      const preview = await previewKnowledgeImport(selectedBrandId, csvText)
      setCsvPreview(preview)
    } catch (previewError) { setError(previewError.message) }
  }

  const handleImport = async () => {
    if (!csvPreview || csvPreview.invalidRows.length || csvPreview.duplicateRows.length) return
    setIsImporting(true); setError('')
    try {
      const { imported } = await commitKnowledgeImport(selectedBrandId, csvPreview.rows.map(({ category, title, content }) => ({ category, title, content })))
      const result = await fetchKnowledge(selectedBrandId)
      setItems(result.knowledge); setVersions(result.versions || [])
      setCsvText(''); setCsvPreview(null); setNotice(`${imported} policies imported.`)
    } catch (importError) { setError(importError.message) }
    finally { setIsImporting(false) }
  }

  const handleExport = async () => {
    try {
      const blob = await exportKnowledge(selectedBrandId)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${brand?.name || 'brand'}-knowledge.csv`; anchor.click()
      URL.revokeObjectURL(url)
    } catch (exportError) { setError(exportError.message) }
  }

  const handleRestore = async (version) => {
    if (!window.confirm(`Restore "${version.title}" from this version?`)) return
    setError(''); setNotice('')
    try {
      await restoreKnowledgeVersion(version.entryId, selectedBrandId, version.id)
      const result = await fetchKnowledge(selectedBrandId)
      setItems(result.knowledge); setVersions(result.versions || [])
      setNotice(`Restored "${version.title}" from history.`)
    } catch (restoreError) { setError(restoreError.message) }
  }

  const handleSave = async (fields) => {
    if (!selectedBrandId) return
    setIsSaving(true)
    setError('')
    setNotice('')
    const payload = { ...fields, brandId: selectedBrandId }
    try {
      const result = editingEntry
        ? await updateKnowledge(editingEntry.id, payload)
        : await createKnowledge(payload)
      setItems((current) => editingEntry
        ? current.map((item) => item.id === editingEntry.id ? result.knowledge : item)
        : [...current, result.knowledge])
      fetchKnowledge(selectedBrandId).then(({ knowledge, versions: history }) => { setItems(knowledge); setVersions(history || []) }).catch(() => {})
      setEditingEntry(null)
      setNotice(editingEntry ? 'Policy updated.' : 'Policy added.')
    } catch (requestError) {
      setError(`Unable to save policy: ${requestError.message}`)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (entry) => {
    if (!window.confirm(`Delete "${entry.title}" from ${brand?.name}?`)) return
    setDeletingId(entry.id)
    setError('')
    setNotice('')
    try {
      await deleteKnowledge(entry.id, selectedBrandId)
      setItems((current) => current.filter((item) => item.id !== entry.id))
      fetchKnowledge(selectedBrandId).then(({ knowledge, versions: history }) => { setItems(knowledge); setVersions(history || []) }).catch(() => {})
      if (editingEntry?.id === entry.id) setEditingEntry(null)
      setNotice('Policy deleted.')
    } catch (requestError) {
      setError(`Unable to delete policy: ${requestError.message}`)
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div>
      <div>
        <div className="page-heading">
          <div><p className="eyebrow">Content intelligence · Policy library</p><h1 className="page-title">Knowledge base</h1><p className="page-subtitle">Keep every answer grounded in the right brand policy.</p></div>
            {brands.length > 0 && (
              <div className="heading-tools">
                <label htmlFor="knowledge-brand-select" className="field-label" style={{ margin: 0 }}>Brand</label>
                <select
                  id="knowledge-brand-select"
                  value={selectedBrandId}
                  onChange={(event) => {
                    setSelectedBrandId(event.target.value)
                    setNotice('')
                  }}
                  className="dark-select"
                >
                  {brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </div>
            )}
        </div>

        {error && <p role="alert" className="notice" style={{ marginBottom: 14 }}>{error}</p>}
        {notice && <p role="status" className="notice notice-success" style={{ marginBottom: 14 }}>{notice}</p>}

        {brand ? (
          <>
          <section className="panel knowledge-import-panel">
            <div className="reply-header"><div><h2 className="panel-title">Import or export policies</h2><p className="panel-kicker">CSV columns: category, title, content · up to 500 rows</p></div><button type="button" className="btn btn-secondary" onClick={handleExport}>↓ Export CSV</button></div>
            <textarea aria-label="Policy CSV" value={csvText} onChange={(event) => { setCsvText(event.target.value); setCsvPreview(null) }} placeholder={'category,title,content\nReturns,Return window,Customers may return within 30 days...'} className="dark-textarea" style={{ minHeight: 88, marginTop: 13 }} />
            <div className="reply-actions"><button type="button" className="btn btn-secondary" onClick={handlePreviewImport} disabled={!csvText.trim()}>Preview import</button>{csvPreview && !csvPreview.invalidRows.length && !csvPreview.duplicateRows.length && <button type="button" className="btn btn-primary" onClick={handleImport} disabled={isImporting}>{isImporting ? 'Importing...' : `Import ${csvPreview.total} rows`}</button>}</div>
            {csvPreview && <div className="retrieval-strip" role="status">Preview: {csvPreview.total} rows · {csvPreview.invalidRows.length} invalid · {csvPreview.duplicateRows.length} duplicate{csvPreview.invalidRows.length ? ` · invalid CSV rows: ${csvPreview.invalidRows.join(', ')}` : ''}{csvPreview.duplicateRows.length ? ` · duplicate CSV rows: ${csvPreview.duplicateRows.join(', ')}` : ''}<div style={{ marginTop: 8 }}>{csvPreview.rows.slice(0, 5).map((row) => <div key={row.rowNumber} style={{ padding: '4px 0' }}>#{row.rowNumber} · {row.category} / {row.title}</div>)}</div></div>}
          </section>
          <div className="knowledge-grid">
            <KnowledgeList
              items={items}
              brandName={brand.name}
              onAdd={() => setEditingEntry(null)}
              onEdit={setEditingEntry}
              onDelete={handleDelete}
              deletingId={deletingId}
            />
            <KnowledgeForm
              key={`${selectedBrandId}-${editingEntry?.id || 'new'}`}
              brandName={brand.name}
              entry={editingEntry}
              isSaving={isSaving}
              onSave={handleSave}
              onCancel={() => setEditingEntry(null)}
            />
          </div>
          <section className="panel" style={{ marginTop: 17, padding: 18 }}><div className="reply-header"><div><h2 className="panel-title">Retrieval impact preview</h2><p className="panel-kicker">How the current policy set matches fixed evaluation questions for {brand.name}.</p></div><span className="pill">{retrievalPreview?.filter((item) => item.passes).length ?? '—'} / {retrievalPreview?.length ?? '—'} pass</span></div>{retrievalPreview?.length ? retrievalPreview.map((item) => <div key={item.id} className="agent-row"><span><span className={`pill ${item.passes ? '' : 'priority-urgent'}`}>{item.passes ? 'Pass' : 'Review'} · {item.id}</span><span style={{ display: 'block', marginTop: 5, color: '#c6c1d0', fontSize: 10 }}>{item.title}</span><span className="muted" style={{ fontSize: 9 }}>Expected: {item.expectedCategories.join(', ') || 'no policy'} · Matched: {item.matchedCategories.join(', ') || 'none'}</span></span></div>) : <p className="empty-state" style={{ marginTop: 12 }}>Retrieval preview will appear when the saved evaluation cases are available.</p>}</section>
          <section className="panel" style={{ marginTop: 17, padding: 18 }}><div className="reply-header"><div><h2 className="panel-title">Policy history</h2><p className="panel-kicker">Restore a previous snapshot if guidance changed by mistake.</p></div><span className="pill">{versions.length} events</span></div>{versions.length ? versions.map((version) => <article key={version.id} className="agent-row" style={{ alignItems: 'start' }}><span><span className="pill">{version.action}</span><span style={{ display: 'block', marginTop: 6, color: '#ded9e9', fontSize: 11 }}>{version.category} · {version.title}</span><span className="muted" style={{ fontSize: 10 }}>by {version.changedBy || 'Unknown'}{version.changeReason ? ` · ${version.changeReason}` : ''}</span></span><span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><time className="muted" style={{ fontSize: 10 }}>{new Date(version.createdAt).toLocaleString()}</time>{version.entryId && <button type="button" className="btn btn-secondary" onClick={() => handleRestore(version)}>Restore</button>}</span></article>) : <p className="empty-state" style={{ marginTop: 12 }}>Policy edits will appear here.</p>}</section>
          </>
        ) : (
          <p className="empty-state">Loading brand policies...</p>
        )}
      </div>
    </div>
  )
}
