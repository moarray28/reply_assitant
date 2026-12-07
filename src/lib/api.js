const API_BASE = '/api'

export async function fetchJson(url, options = {}) {
  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  })

  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: 'Request failed.' }))
    const error = new Error(payload.error || 'Request failed')
    error.payload = payload
    throw error
  }

  if (response.status === 204) return null
  return response.json()
}

export async function fetchBrands() {
  return fetchJson('/brands')
}

export async function fetchConversations(brandId, filters = {}) {
  const params = new URLSearchParams()
  if (brandId) params.set('brandId', brandId)
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  })
  const query = params.size ? `?${params.toString()}` : ''
  return fetchJson(`/conversations${query}`)
}

export async function updateConversation(id, changes) {
  return fetchJson(`/conversations/${encodeURIComponent(id)}`, {
    method: 'PATCH', body: JSON.stringify(changes),
  })
}

export async function fetchAssignmentHistory(id) {
  return fetchJson(`/conversations/${encodeURIComponent(id)}`)
}

export async function fetchAssignableAgents() {
  return fetchJson('/agents/assignable')
}

export async function submitAiFeedback(id, feedback) {
  return fetchJson(`/ai-logs/${encodeURIComponent(id)}/feedback`, {
    method: 'POST', body: JSON.stringify({ feedback }),
  })
}

export async function fetchKnowledge(brandId) {
  const query = brandId ? `?brandId=${encodeURIComponent(brandId)}` : ''
  return fetchJson(`/knowledge${query}`)
}

export async function fetchKnowledgeImpact(brandId) {
  const query = brandId ? `?brandId=${encodeURIComponent(brandId)}` : ''
  return fetchJson(`/knowledge/impact${query}`)
}

export async function previewKnowledgeImport(brandId, csv) {
  return fetchJson('/knowledge', { method: 'POST', body: JSON.stringify({ brandId, csv }) })
}

export async function commitKnowledgeImport(brandId, rows) {
  return fetchJson('/knowledge', { method: 'POST', body: JSON.stringify({ brandId, rows, changeReason: 'CSV import' }) })
}

export async function exportKnowledge(brandId) {
  const response = await fetch(`/api/knowledge?brandId=${encodeURIComponent(brandId)}&format=csv`, { credentials: 'same-origin' })
  if (!response.ok) throw new Error('Unable to export policies.')
  return response.blob()
}

export async function generateReply({ conversationId, brandId, customerMessage, outputFormat }) {
  return fetchJson('/generate-reply', {
    method: 'POST',
    body: JSON.stringify({ conversationId, brandId, customerMessage, outputFormat }),
  })
}

export async function createKnowledge(entry) {
  return fetchJson('/knowledge', { method: 'POST', body: JSON.stringify(entry) })
}

export async function updateKnowledge(id, entry) {
  return fetchJson(`/knowledge/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(entry),
  })
}

export async function deleteKnowledge(id, brandId) {
  return fetchJson(`/knowledge/${encodeURIComponent(id)}?brandId=${encodeURIComponent(brandId)}`, {
    method: 'DELETE',
  })
}

export async function restoreKnowledgeVersion(id, brandId, versionId) {
  return fetchJson(`/knowledge/${encodeURIComponent(id)}/restore`, {
    method: 'POST', body: JSON.stringify({ brandId, versionId, changeReason: 'Restored from policy history' }),
  })
}

export async function approveReply(conversationId, { content, aiLogId, originalAiResponse, idempotencyKey }) {
  return fetchJson(`/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content, aiLogId, originalAiResponse, idempotencyKey }),
  })
}
