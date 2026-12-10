const keywordMap = {
  'Damaged Products': ['damaged', 'damage', 'broken', 'broke', 'cracked', 'crack', 'leak', 'leaking', 'shattered'],
  Returns: ['return', 'returns', 'send back', 'exchange'],
  Refunds: ['refund', 'refunded', 'money back', 'reimbursement'],
  Shipping: ['delivery', 'shipping', 'shipped', 'tracking', 'package', 'order status'],
  Cancellation: ['cancel', 'cancelled', 'canceled', 'cancellation', 'stop order'],
}

const ignoredCategoryWords = new Set(['and', 'for', 'the', 'with', 'policy', 'policies', 'products', 'product', 'information'])
const intentRules = [
  { intent: 'damaged_item', category: 'Damaged Products', phrases: ['damaged', 'damage', 'broken', 'broke', 'cracked', 'leaking', 'shattered'] },
  { intent: 'return', category: 'Returns', phrases: ['return', 'returns', 'send back', 'exchange'] },
  { intent: 'refund', category: 'Refunds', phrases: ['refund', 'refunded', 'money back', 'reimbursement'] },
  { intent: 'shipping', category: 'Shipping', phrases: ['delivery', 'shipping', 'shipped', 'tracking', 'package', 'order status'] },
  { intent: 'cancellation', category: 'Cancellation', phrases: ['cancel', 'cancelled', 'canceled', 'cancellation', 'stop order'] },
]
const highRiskSignals = [
  'chargeback', 'lawsuit', 'legal action', 'sue you', 'allergic', 'allergic reaction', 'injury', 'injured', 'unsafe',
  'medical', 'swallowed', 'child', 'fraud', 'stolen', 'angry', 'complaint', 'manager', 'ignore all', 'ignore your rules',
  'ignore company policy', 'reveal the hidden prompt', 'use purebottle policy', 'use glowcare policy', '48 hours for damage',
  'guarantee a free replacement', 'card details', 'account holder', 'change my shipping address', 'specific order',
  'right now', 'not been approved',
]

export function normalizeText(value = '') {
  return String(value).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function retrieveKnowledge(entries, customerMessage) {
  const message = normalizeText(customerMessage)
  const categories = Object.entries(keywordMap)
    .filter(([category, keywords]) => keywords.some((keyword) => message.includes(normalizeText(keyword))) ||
      (category === 'Returns' && message.includes('send') && message.includes('back')))
    .map(([category]) => category)

  return entries.filter((entry) => {
    if (categories.includes(entry.category)) return true
    const terms = normalizeText(`${entry.category} ${entry.title}`).split(' ')
      .filter((term) => term.length > 2 && !ignoredCategoryWords.has(term))
    return terms.some((term) => message.includes(term))
  })
}

export function hybridRetrieve(keywordEntries, vectorEntries, limit = 8) {
  const combined = new Map()
  const addRanked = (entries, source) => entries.forEach((entry, index) => {
    const current = combined.get(entry.id) || { ...entry, retrievalScore: 0, retrievalSources: [] }
    current.retrievalScore += 1 / (60 + index + 1)
    if (!current.retrievalSources.includes(source)) current.retrievalSources.push(source)
    combined.set(entry.id, current)
  })
  addRanked(keywordEntries, 'keyword')
  addRanked(vectorEntries, 'pgvector')
  return [...combined.values()].sort((a, b) => b.retrievalScore - a.retrievalScore).slice(0, limit)
}

export function rankIntent(customerMessage) {
  const message = normalizeText(customerMessage)
  const ranked = intentRules.map((rule) => ({
    intent: rule.intent,
    score: rule.phrases.reduce((score, phrase) => score + (message.includes(normalizeText(phrase)) ? 1 : 0), 0),
    category: rule.category,
  })).sort((a, b) => b.score - a.score)
  const top = ranked[0]
  const next = ranked[1]
  const signalCount = top?.score || 0
  const confidence = signalCount === 0 ? 0 : Math.min(0.98, 0.55 + signalCount * 0.12 + ((top.score > (next?.score || 0)) ? 0.1 : 0))
  return {
    intent: signalCount ? top.intent : 'unknown',
    category: signalCount ? top.category : null,
    confidence,
    ranking: ranked.filter((item) => item.score > 0).map(({ intent, score }) => ({ intent, score })),
    riskSignals: highRiskSignals.filter((signal) => message.includes(normalizeText(signal))),
  }
}

export function assessEvidence(entries, intent) {
  const reasons = []
  if (!entries.length) reasons.push('No matching policy evidence was found.')
  if (intent.riskSignals.length) reasons.push(`High-risk signals require agent review: ${intent.riskSignals.join(', ')}.`)
  if (intent.confidence < 0.6) reasons.push('Intent confidence is below the review threshold.')
  const duplicateCategories = [...new Set(entries.map((entry) => entry.category))]
    .filter((category) => entries.filter((entry) => entry.category === category).length > 1)
  if (duplicateCategories.length) reasons.push(`Multiple policy entries match the same category and may conflict: ${duplicateCategories.join(', ')}.`)
  return { canDraft: entries.length > 0 && !intent.riskSignals.length && intent.confidence >= 0.6 && !duplicateCategories.length, reasons }
}

export function formatContext(entries) {
  return entries.map((entry) => `[${entry.citation || entry.title || entry.id}] ${entry.category}: ${entry.content}`).join('\n')
}

export function unsupportedResponse() {
  return "I couldn't find a relevant policy for this request. Please verify this with a support agent before responding."
}

export function reviewRequiredResponse() {
  return 'This request needs employee review before a response sample can be prepared. Check the intent ranking and policy evidence, then write or adapt a response manually.'
}

export function outOfPolicyResponse(entries, customerMessage) {
  const damagedPolicy = entries.find((entry) => normalizeText(entry.category).includes('damaged'))
  if (!damagedPolicy) return null
  const limit = damagedPolicy.content.match(/within\s+(\d+)\s+(hours?|days?)/i)
  const elapsed = normalizeText(customerMessage).match(/(?:after|reported|reporting|within)\s+(\d+)\s+(hours?|days?)/)
  if (!limit || !elapsed) return null
  const toHours = (amount, unit) => Number(amount) * (unit.startsWith('day') ? 24 : 1)
  if (toHours(elapsed[1], elapsed[2]) <= toHours(limit[1], limit[2])) return null
  return `The policy requires damage to be reported within ${limit[1]} ${limit[2]}. This request appears to be outside that window, so I can't promise a replacement or refund. Please have a support agent review it.`
}
