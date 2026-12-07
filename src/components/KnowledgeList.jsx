export default function KnowledgeList({ items, brandName, onAdd, onEdit, onDelete, deletingId }) {
  return (
    <section className="knowledge-list-panel panel">
      <div className="reply-header" style={{ marginBottom: 16 }}>
        <div><h2 className="panel-title">{brandName} policies</h2><p className="panel-kicker">{items.length} entries · Brand scoped</p></div>
        <button type="button" onClick={onAdd} className="btn btn-primary">
          + Add policy
        </button>
      </div>

      {items.length === 0 ? (
        <p className="empty-state">No knowledge entries for this brand yet.</p>
      ) : (
        <div>
          {items.map((item) => (
            <article key={item.id} className="knowledge-card">
              <div className="knowledge-card-head">
                <div>
                  <span className="pill">{item.category}</span>
                  <p className="knowledge-card-title">{item.title}</p>
                  <p className="knowledge-card-body">{item.content}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" onClick={() => onEdit(item)} className="btn btn-secondary">Edit</button>
                  <button
                    type="button"
                    onClick={() => onDelete(item)}
                    disabled={deletingId === item.id}
                    className="btn btn-danger"
                  >
                    {deletingId === item.id ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
