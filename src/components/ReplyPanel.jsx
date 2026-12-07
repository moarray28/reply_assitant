export default function ReplyPanel({
  suggestion = 'AI service is currently unavailable. Please draft the response manually.',
  retrievedKnowledge = [],
  generationMetadata = null,
  outputFormat = 'chat',
  onOutputFormatChange,
  isLoading = false,
  isSaving = false,
  canFeedback = false,
  feedback = '',
  onGenerate,
  onRegenerate,
  onApprove,
  onEdit,
  onFeedback,
}) {
  return (
    <section className="reply-panel panel">
      <div className="reply-header">
        <div><h3 className="panel-title">Prepare a response sample</h3><p className="panel-kicker">Internal draft only · An employee reviews and sends outside this app</p></div>
        <button
          type="button"
          onClick={onGenerate}
          disabled={isLoading}
          className="btn btn-primary"
        >
          {isLoading ? 'Generating...' : 'Generate Reply'}
        </button>
      </div>

      <label className="output-format-control"><span className="field-label">Sample format</span><select className="dark-select" value={outputFormat} onChange={(event) => onOutputFormatChange?.(event.target.value)}><option value="chat">Chat reply</option><option value="email">Email</option><option value="phone_script">Phone script</option></select></label>

      <textarea
        value={suggestion}
        onChange={(event) => onEdit?.(event.target.value)}
        placeholder="Generate a suggestion or write a manual response..."
        className="dark-textarea reply-textarea"
      />

      <div className="reply-actions">
        <button
          type="button"
          onClick={() => onEdit?.(suggestion)}
          className="btn btn-secondary"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={onRegenerate}
          disabled={isLoading}
          className="btn btn-secondary"
        >
          Regenerate
        </button>
        <button
          type="button"
          onClick={onApprove}
          disabled={!suggestion.trim() || isLoading || isSaving}
          className="btn btn-success"
        >
          {isSaving ? 'Saving...' : 'Approve & Save Draft'}
        </button>
      </div>

      {canFeedback && <div className="reply-feedback"><span className="field-label" style={{ margin: 0 }}>Was this draft useful?</span>{[['accepted', 'Helpful'], ['edited', 'Needed edits'], ['rejected', 'Not useful']].map(([value, label]) => <button key={value} type="button" disabled={feedback === value} aria-pressed={feedback === value} onClick={() => onFeedback?.(value)} className={`btn ${feedback === value ? 'btn-primary' : 'btn-secondary'}`}>{label}</button>)}</div>}

      <div className="retrieval-strip">
        <span className="retrieval-label">Knowledge context</span>{' · '}{retrievedKnowledge.length ? retrievedKnowledge.map((item) => item.category).join(', ') : 'No relevant policy loaded'}
      </div>
      {generationMetadata?.intent && <p className="generation-trace">Top intent: <strong>{generationMetadata.intent.intent}</strong> · Confidence {Math.round(generationMetadata.intent.confidence * 100)}% · {generationMetadata.evidence?.canDraft ? 'Evidence threshold met' : `Agent review: ${generationMetadata.evidence?.reasons?.join(' ') || 'required'}`}</p>}
    </section>
  )
}
