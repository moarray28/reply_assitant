'use client'

import { useEffect, useState } from 'react'

export default function InsightsPage() {
  const [report, setReport] = useState(null)
  const [evaluation, setEvaluation] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      fetch('/api/reports/ai-quality', { cache: 'no-store' }),
      fetch('/api/reports/evaluation', { cache: 'no-store' }),
    ])
      .then(async ([qualityResponse, evaluationResponse]) => {
        const [payload, evaluationPayload] = await Promise.all([qualityResponse.json(), evaluationResponse.json()])
        if (!qualityResponse.ok) throw new Error(payload.error || 'Unable to load AI quality report.')
        if (!evaluationResponse.ok) throw new Error(evaluationPayload.error || 'Unable to load evaluation report.')
        if (active) { setReport(payload); setEvaluation(evaluationPayload) }
      })
      .catch((requestError) => { if (active) setError(requestError.message) })
    return () => { active = false }
  }, [])

  const feedback = Object.fromEntries((report?.feedback || []).map((item) => [item.feedback, item.count]))
  const totals = report?.totals

  return <div>
    <div className="page-heading"><div><p className="eyebrow">Quality · Observability</p><h1 className="page-title">AI insights</h1><p className="page-subtitle">Review draft volume, agent feedback, and model performance from recorded usage.</p></div><span className="pill">Live database report</span></div>
    {error && <p role="alert" className="notice">{error}</p>}
    {!report && !error && <p className="empty-state">Loading AI quality metrics...</p>}
    {report && <>
      <div className="metric-grid">
        {[
          ['Drafts generated', totals.totalDrafts ?? 0],
          ['Agent feedback', Object.values(feedback).reduce((sum, count) => sum + count, 0)],
          ['Average latency', totals.averageLatencyMs ? `${totals.averageLatencyMs} ms` : '—'],
          ['Provider errors', totals.providerErrors ?? 0],
          ['Estimated cost', totals.pricedDrafts ? `$${Number(totals.estimatedCostUsd).toFixed(6)}` : 'Not configured'],
        ].map(([label, value]) => <article key={label} className="panel metric-card"><span className="summary-label">{label}</span><strong>{value}</strong></article>)}
      </div>
      <div className="insights-grid">
        <section className="panel insights-panel"><h2 className="panel-title">Agent feedback</h2><p className="panel-kicker">Feedback is recorded against each generated draft.</p>
          {['accepted', 'edited', 'rejected'].map((key) => <div key={key} className="metric-row"><span className="feedback-name">{key}</span><span className="metric-bar"><i style={{ width: `${feedback[key] ? Math.max(4, feedback[key] / Math.max(1, Object.values(feedback).reduce((a,b) => a+b,0)) * 100) : 0}%` }} /></span><b>{feedback[key] || 0}</b></div>)}
          {!Object.values(feedback).some(Boolean) && <p className="empty-state" style={{ marginTop: 14 }}>No draft feedback yet. Ask agents to rate suggestions from the inbox.</p>}
        </section>
        <section className="panel insights-panel"><h2 className="panel-title">Model usage</h2><p className="panel-kicker">Provider token counts are shown when returned.</p>
          {report.models.length ? report.models.map((model) => <div key={model.model} className="model-row"><div><strong>{model.model}</strong><span>{model.count} drafts · {model.averageLatencyMs ?? '—'} ms average · {model.pricedDrafts ? `$${Number(model.estimatedCostUsd).toFixed(6)} estimated` : 'cost unavailable'}</span></div><span className="pill">{(model.promptTokens || 0) + (model.completionTokens || 0)} tokens</span></div>) : <p className="empty-state" style={{ marginTop: 14 }}>No provider-backed drafts recorded yet.</p>}
        </section>
      </div>
      {evaluation && <section className="panel insights-panel" style={{ marginTop: 15 }}><div className="reply-header"><div><h2 className="panel-title">Fixed retrieval evaluation</h2><p className="panel-kicker">Deterministic policy retrieval against the cases in evaluation/test_cases.json. This does not invoke an LLM.</p></div><span className={`pill ${evaluation.failed ? 'priority-urgent' : ''}`}>{evaluation.passed} / {evaluation.total} passing</span></div><div className="evaluation-list">{evaluation.results.map((item) => <article key={item.id} className="agent-row"><span><span className={`pill ${item.passes ? '' : 'priority-urgent'}`}>{item.passes ? 'Pass' : 'Review'} · {item.id}</span><span style={{ display: 'block', marginTop: 5, color: '#ded9e9', fontSize: 11 }}>{item.title} · {item.brand}</span><span className="muted" style={{ fontSize: 9 }}>Expected: {item.expectedCategories.join(', ') || 'no policy'} · Matched: {item.matchedCategories.join(', ') || 'none'}{item.reason ? ` · ${item.reason}` : ''}</span></span></article>)}</div></section>}
      <p className="report-footnote">Cost is an estimate from optional model rates in the Python service environment and provider token usage; drafts without both are excluded. It is not a billing statement. Evaluation checks deterministic retrieval only, not generated-answer quality. This report does not measure customer outcomes because the app has no external messaging integration.</p>
    </>}
  </div>
}
