export default function RetrievedKnowledge({ items, metadata }) {
  return (
    <section className="panel" style={{ padding: 17, marginTop: 15 }}>
      <div style={{ marginBottom: 12 }}><h3 className="panel-title">Evidence shown to employee</h3><p className="panel-kicker">Inspect the exact policy passages behind the sample. This app does not deliver messages.</p></div>
      {metadata?.retrievalMethod && <p className="panel-kicker">Retrieval strategy: {metadata.retrievalMethod}{metadata.citedPolicyIds?.length ? ` · Model cited ${metadata.citedPolicyIds.length} source(s)` : ''}</p>}
      {metadata?.intent?.ranking?.length > 0 && <p className="panel-kicker">Intent ranking: {metadata.intent.ranking.map((item) => `${item.intent} (${item.score})`).join(' · ')}</p>}
      {items.length === 0 ? (
        <p className="muted" style={{ fontSize: 11 }}>No relevant policy found for this conversation.</p>
      ) : (
        <ul style={{ display: 'grid', gap: 9, padding: 0, margin: 0, listStyle: 'none' }}>
          {items.map((item) => (
            <li key={item.id} className="knowledge-card" style={{ marginTop: 0 }}>
              <p className="eyebrow">{item.category}</p>
              <p className="knowledge-card-title" style={{ marginTop: 0 }}>{item.title}</p>
              <p className="knowledge-card-body">{item.content}</p>
              <p className="panel-kicker">Source: {item.citation || `${item.category} › ${item.title}`}</p>
              <p className="panel-kicker">Retrieved by: {item.retrievalSources?.join(' + ') || metadata?.retrievalMethod || 'keyword'}{metadata?.citedPolicyIds?.includes(item.id) ? ' · Cited in sample' : ''}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
