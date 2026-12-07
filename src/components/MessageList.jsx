export default function MessageList({ messages }) {
  return (
    <section className="message-panel panel">
      <div className="reply-header"><div><h2 className="panel-title">Conversation thread</h2><p className="panel-kicker">Customer messages and employee-saved response samples</p></div><span className="pill">{messages.length} messages</span></div>
      <div className="message-stack">
        {messages.map((message) => {
          const isAgent = message.sender !== 'customer'
          return <div key={message.id} className={`message-row ${isAgent ? 'message-row-agent' : ''}`}>
            <span className={`message-avatar ${isAgent ? 'message-avatar-agent' : ''}`}>{isAgent ? 'A' : 'C'}</span>
            <div className="message-bubble"><div className="message-sender">{message.sender}</div><p style={{ margin: 0 }}>{message.content}</p></div>
          </div>
        })}
      </div>
    </section>
  )
}
