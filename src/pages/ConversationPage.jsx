'use client'

import { useEffect, useMemo, useState } from 'react'
import ConversationList from '../components/ConversationList'
import MessageList from '../components/MessageList'
import ReplyPanel from '../components/ReplyPanel'
import RetrievedKnowledge from '../components/RetrievedKnowledge'
import { approveReply, fetchAssignableAgents, fetchAssignmentHistory, fetchBrands, fetchConversations, generateReply, submitAiFeedback, updateConversation } from '../lib/api'

const manualFallback = 'AI service is currently unavailable. Please draft the response manually.'

export default function ConversationPage({ user }) {
  const [brands, setBrands] = useState([])
  const [conversations, setConversations] = useState([])
  const [selectedConversationId, setSelectedConversationId] = useState('')
  const [selectedBrandId, setSelectedBrandId] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [queueCounts, setQueueCounts] = useState({})
  const [assignmentHistory, setAssignmentHistory] = useState([])
  const [assignableAgents, setAssignableAgents] = useState([])
  const [suggestion, setSuggestion] = useState('')
  const [retrievedKnowledge, setRetrievedKnowledge] = useState([])
  const [generationMetadata, setGenerationMetadata] = useState(null)
  const [outputFormat, setOutputFormat] = useState('chat')
  const [aiLogId, setAiLogId] = useState(null)
  const [feedback, setFeedback] = useState('')
  const [approvalKey, setApprovalKey] = useState('')
  const [originalAiResponse, setOriginalAiResponse] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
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
    let active = true
    fetchAssignableAgents().then(({ agents }) => { if (active) setAssignableAgents(agents) }).catch(() => { if (active) setAssignableAgents([]) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 250)
    return () => window.clearTimeout(timeout)
  }, [search])

  useEffect(() => {
    if (!selectedBrandId) return undefined
    let active = true
    setError('')
    setNotice('')
    setSuggestion('')
    setRetrievedKnowledge([])
    setGenerationMetadata(null)
    setAiLogId(null)
    setFeedback('')
    setApprovalKey('')
    setOriginalAiResponse('')

    fetchConversations(selectedBrandId, { query: debouncedSearch, status: statusFilter, priority: priorityFilter, page })
      .then(({ conversations: results, pagination: paging, queueCounts: counts }) => {
        if (!active) return
        setConversations(results)
        setPagination(paging)
        setQueueCounts(counts || {})
        setSelectedConversationId((current) => results.some((item) => item.id === current) ? current : (results[0]?.id || ''))
      })
      .catch((requestError) => {
        if (active) {
          setConversations([])
          setSelectedConversationId('')
          setError(`Unable to load conversations: ${requestError.message}`)
        }
      })

    return () => { active = false }
  }, [selectedBrandId, debouncedSearch, statusFilter, priorityFilter, page])

  const visibleConversations = useMemo(
    () => conversations.filter((conversation) => conversation.brandId === selectedBrandId),
    [conversations, selectedBrandId],
  )
  const selectedConversation = visibleConversations.find((conversation) => conversation.id === selectedConversationId) ?? null
  const selectedBrand = brands.find((brand) => brand.id === selectedBrandId) ?? null

  useEffect(() => {
    if (!selectedConversationId) { setAssignmentHistory([]); return undefined }
    let active = true
    fetchAssignmentHistory(selectedConversationId).then(({ assignmentHistory: history }) => {
      if (active) setAssignmentHistory(history || [])
    }).catch(() => { if (active) setAssignmentHistory([]) })
    return () => { active = false }
  }, [selectedConversationId])

  const changeFilter = (setter, value) => { setter(value); setPage(1) }

  const handleConversationUpdate = async (changes) => {
    if (!selectedConversation) return
    setError('')
    try {
      const { conversation } = await updateConversation(selectedConversation.id, changes)
      const assigneeEmail = changes.assignedAgentId === undefined
        ? selectedConversation.assignedAgentEmail
        : assignableAgents.find((agent) => agent.id === changes.assignedAgentId)?.email || ''
      setConversations((current) => current.map((item) => item.id === selectedConversation.id ? { ...item, ...conversation, assignedAgentEmail: assigneeEmail } : item))
      if (Object.hasOwn(changes, 'assignedAgentId')) {
        const { assignmentHistory: history } = await fetchAssignmentHistory(selectedConversation.id)
        setAssignmentHistory(history || [])
      }
      if (changes.status && statusFilter !== 'all' && changes.status !== statusFilter) setStatusFilter('all')
      if (changes.priority && priorityFilter !== 'all' && changes.priority !== priorityFilter) setPriorityFilter('all')
      setNotice('Conversation updated.')
    } catch (updateError) {
      setError(updateError.message)
    }
  }

  const handleGenerateReply = async () => {
    if (!selectedConversation || !selectedBrand || isLoading) return
    const latestCustomerMessage = [...selectedConversation.messages].reverse().find((message) => message.sender === 'customer')
    if (!latestCustomerMessage) {
      setError('This conversation does not have a customer message to answer.')
      return
    }

    setIsLoading(true)
    setError('')
    setNotice('')
    try {
      const result = await generateReply({
        conversationId: selectedConversation.id,
        brandId: selectedBrand.id,
        customerMessage: latestCustomerMessage.content,
        outputFormat,
      })
      setSuggestion(result.suggestedResponse)
      setOriginalAiResponse(result.suggestedResponse)
      setRetrievedKnowledge(result.retrievedContext || [])
      setGenerationMetadata(result.metadata || null)
      setAiLogId(result.logId || null)
      setFeedback('')
    } catch (requestError) {
      setSuggestion((current) => current || manualFallback)
      setRetrievedKnowledge(requestError.payload?.retrievedContext || [])
      setGenerationMetadata(requestError.payload?.metadata || null)
      setAiLogId(requestError.payload?.logId || null)
      setFeedback('')
      setOriginalAiResponse('')
      setError(requestError.message || manualFallback)
    } finally {
      setIsLoading(false)
    }
  }

  const handleApprove = async () => {
    if (!selectedConversation || !suggestion.trim() || isSaving) return
    setIsSaving(true)
    const stableApprovalKey = approvalKey || crypto.randomUUID()
    setApprovalKey(stableApprovalKey)
    setError('')
    setNotice('')
    try {
      const { message } = await approveReply(selectedConversation.id, {
        content: suggestion.trim(),
        aiLogId,
        originalAiResponse,
        idempotencyKey: stableApprovalKey,
      })
      setConversations((current) => current.map((conversation) =>
        conversation.id === selectedConversation.id
          ? { ...conversation, messages: [...conversation.messages, message] }
          : conversation,
      ))
      setNotice('Approved response sample saved to the conversation for employee use.')
      setSuggestion('')
      setRetrievedKnowledge([])
      setAiLogId(null)
      setFeedback('')
      setApprovalKey('')
      setOriginalAiResponse('')
    } catch (requestError) {
      setError(`Unable to save the response: ${requestError.message}`)
    } finally {
      setIsSaving(false)
    }
  }

  const handleFeedback = async (value) => {
    if (!aiLogId) return
    setError('')
    try {
      await submitAiFeedback(aiLogId, value)
      setFeedback(value)
      setNotice('Draft feedback recorded.')
    } catch (feedbackError) { setError(feedbackError.message) }
  }

  if (!selectedBrand) {
    return <div className="empty-state">{error || 'Loading your workspace...'}</div>
  }

  return (
    <div>
      <div>
        <div className="page-heading">
          <div><p className="eyebrow">Customer experience · Workspace</p><h1 className="page-title">Support inbox</h1><p className="page-subtitle">Grounded answers, thoughtfully reviewed by your team.</p></div>
          <div className="heading-tools"><span className="pill"><span className="status-dot" /> Workspace online</span>
              <label htmlFor="conversation-brand" className="field-label" style={{ margin: 0 }}>Brand</label>
              <select
                id="conversation-brand"
                value={selectedBrandId}
                onChange={(event) => setSelectedBrandId(event.target.value)}
                className="dark-select"
              >
                {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
              </select>
          </div>
        </div>

        {error && <p role="alert" className="notice" style={{ marginBottom: 14 }}>{error}</p>}
        {notice && <p role="status" className="notice notice-success" style={{ marginBottom: 14 }}>{notice}</p>}

        <section className="panel inbox-toolbar">
          <div className="inbox-search"><span aria-hidden="true">⌕</span><input aria-label="Search conversations" value={search} onChange={(event) => changeFilter(setSearch, event.target.value)} placeholder="Search customers, orders, or messages..." className="dark-input" /></div>
          <div className="queue-counts">{['open', 'pending', 'resolved'].map((status) => <button key={status} type="button" onClick={() => changeFilter(setStatusFilter, statusFilter === status ? 'all' : status)} className={`queue-chip ${statusFilter === status ? 'queue-chip-active' : ''}`}><span>{status}</span><b>{queueCounts[status] || 0}</b></button>)}</div>
          <label className="priority-filter"><span className="field-label" style={{ margin: 0 }}>Priority</span><select aria-label="Filter by priority" value={priorityFilter} onChange={(event) => changeFilter(setPriorityFilter, event.target.value)} className="dark-select"><option value="all">All priorities</option><option value="urgent">Urgent</option><option value="high">High</option><option value="normal">Normal</option></select></label>
        </section>

        {!selectedConversation ? (
          <div className="empty-state">
            {pagination.total ? 'No conversations match these filters.' : `No conversations available for ${selectedBrand.name}.`}
          </div>
        ) : (
          <>
            <div className="conversation-summary panel">
                <div><p className="summary-label">Customer</p><p className="summary-value">{selectedConversation.customerName}</p></div>
                <div><p className="summary-label">Order ref</p><p className="summary-value">{selectedConversation.orderId}</p></div>
                <div><p className="summary-label">Brand</p><p className="summary-value">{selectedBrand.name}</p></div>
                <div><p className="summary-label">Status</p><p className="summary-value"><span className="pill">{selectedConversation.status}</span></p></div>
              </div>

            <div className="conversation-controls panel">
              <label><span className="field-label">Queue status</span><select className="dark-select" value={selectedConversation.status} onChange={(event) => handleConversationUpdate({ status: event.target.value })}><option value="open">Open</option><option value="pending">Pending</option><option value="resolved">Resolved</option></select></label>
              <label><span className="field-label">Priority</span><select className="dark-select" value={selectedConversation.priority} onChange={(event) => handleConversationUpdate({ priority: event.target.value })}><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
              <label><span className="field-label">Assigned agent</span><select className="dark-select" value={selectedConversation.assignedAgentId || ''} onChange={(event) => handleConversationUpdate({ assignedAgentId: event.target.value || null })}><option value="">Unassigned</option>{assignableAgents.map((agent) => <option key={agent.id} value={agent.id}>{agent.id === user.id ? `${agent.email} (you)` : agent.email}</option>)}</select></label>
              <div className="assignment-history"><span className="field-label">Recent assignment activity</span>{assignmentHistory.length ? assignmentHistory.slice(0, 3).map((entry) => <p key={entry.id}>{entry.actorEmail || 'Former agent'} assigned to {entry.newAgentEmail || 'Unassigned'} <time>{new Date(entry.createdAt).toLocaleDateString()}</time></p>) : <p>No assignment changes yet.</p>}</div>
            </div>

            <div className="conversation-layout">
              <ConversationList
                conversations={visibleConversations}
                selectedId={selectedConversation.id}
                onSelect={(id) => {
                  setSelectedConversationId(id)
                  setSuggestion('')
                  setRetrievedKnowledge([])
                  setAiLogId(null)
                  setFeedback('')
                  setApprovalKey('')
                  setOriginalAiResponse('')
                  setError('')
                  setNotice('')
                }}
              />
              <div className="flex-1 space-y-6">
                <MessageList messages={selectedConversation.messages} />
                <ReplyPanel
                  suggestion={suggestion}
                  retrievedKnowledge={retrievedKnowledge}
                  generationMetadata={generationMetadata}
                  outputFormat={outputFormat}
                  onOutputFormatChange={setOutputFormat}
                  isLoading={isLoading}
                  isSaving={isSaving}
                  feedback={feedback}
                  canFeedback={Boolean(aiLogId && originalAiResponse)}
                  onGenerate={handleGenerateReply}
                  onRegenerate={handleGenerateReply}
                  onApprove={handleApprove}
                  onEdit={setSuggestion}
                  onFeedback={handleFeedback}
                />
                <RetrievedKnowledge items={retrievedKnowledge} metadata={generationMetadata} />
              </div>
            </div>
            {pagination.pages > 1 && <div className="pagination-row"><span className="muted">Page {pagination.page} of {pagination.pages} · {pagination.total} results</span><div className="reply-actions" style={{ marginTop: 0 }}><button className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button><button className="btn btn-secondary" disabled={page >= pagination.pages} onClick={() => setPage((value) => Math.min(pagination.pages, value + 1))}>Next</button></div></div>}
          </>
        )}
      </div>
    </div>
  )
}
