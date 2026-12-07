function responseTime(seconds) {
  if (seconds == null) return 'Awaiting first reply'
  if (seconds < 60) return `First reply ${seconds}s`
  if (seconds < 3600) return `First reply ${Math.round(seconds / 60)}m`
  return `First reply ${(seconds / 3600).toFixed(1)}h`
}

export default function ConversationList({ conversations, selectedId, onSelect }) {
  return (
    <aside className="conversation-sidebar panel">
      <div className="conversation-topline" style={{ padding: '0 7px 7px' }}>
        <div><h2 className="panel-title">Conversations</h2><p className="panel-kicker">Recent customer threads</p></div>
        <span className="pill">
          {conversations.length}
        </span>
      </div>

      <div>
        {conversations.map((conversation) => (
          <button
            key={conversation.id}
            type="button"
            onClick={() => onSelect(conversation.id)}
            className={`conversation-item ${
              selectedId === conversation.id
                ? 'conversation-item-active'
                : ''
            }`}
          >
            <div className="conversation-topline">
              <p className="conversation-name">{conversation.customerName}</p>
              <span className="muted" style={{ fontSize: 9 }}>{conversation.orderId}</span>
            </div>
            <p className="conversation-meta"><span>{conversation.status}{conversation.assignedAgentEmail ? ` · ${conversation.assignedAgentEmail}` : ''}</span><span className={`priority-label priority-${conversation.priority || 'normal'}`}>{conversation.priority || 'normal'}</span></p>
            <p className="conversation-meta"><span>{responseTime(conversation.firstResponseSeconds)}</span></p>
            <p className="conversation-preview">
              {conversation.messages[conversation.messages.length - 1]?.content}
            </p>
          </button>
        ))}
      </div>
    </aside>
  )
}
