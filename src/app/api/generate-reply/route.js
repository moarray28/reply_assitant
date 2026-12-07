import { NextResponse } from 'next/server'
import { assessEvidence, formatContext, outOfPolicyResponse, rankIntent, retrieveKnowledge, reviewRequiredResponse, unsupportedResponse } from '@/lib/retrieval'
import { HttpError, readJson, requiredString, withAuth } from '../_lib/http'
import { consumeRateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

async function generateWithAgentService(brand, customerMessage, retrievedContext, outputFormat) {
  const serviceUrl = process.env.AGENT_SERVICE_URL
  const serviceToken = process.env.AGENT_SERVICE_TOKEN
  if (!serviceUrl || !serviceToken || serviceToken.startsWith('replace-')) {
    throw new HttpError(503, 'AI agent service is not configured. Please draft the response manually.')
  }
  try {
    const response = await fetch(new URL('/generate', serviceUrl), {
      method: 'POST',
      signal: AbortSignal.timeout(28000),
      headers: {
        'X-Internal-Token': serviceToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        brand,
        customer_message: customerMessage,
        retrieved_context: retrievedContext,
        output_format: outputFormat,
      }),
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new HttpError(response.status >= 500 ? response.status : 502, payload?.detail || 'AI agent could not generate a reply.')
    if (typeof payload?.suggestedResponse !== 'string' || !payload.suggestedResponse.trim()) {
      throw new HttpError(502, 'AI agent returned an empty or invalid reply.')
    }
    return {
      suggestedResponse: payload.suggestedResponse.trim(),
      model: typeof payload.model === 'string' ? payload.model : process.env.OPENROUTER_MODEL || null,
      latencyMs: Number.isInteger(payload.latencyMs) ? payload.latencyMs : null,
      promptTokens: Number.isInteger(payload.promptTokens) ? payload.promptTokens : null,
      completionTokens: Number.isInteger(payload.completionTokens) ? payload.completionTokens : null,
      estimatedCostUsd: Number.isFinite(payload.estimatedCostUsd) ? payload.estimatedCostUsd : null,
    }
  } catch (error) {
    if (error instanceof HttpError) throw error
    if (error.name === 'TimeoutError' || error.name === 'AbortError') throw new HttpError(504, 'AI service timed out. Please draft the response manually.')
    throw new HttpError(503, 'AI agent service is unavailable. Please draft the response manually.')
  }
}

export async function POST(request) {
  return withAuth(async ({ database, user }) => {
    if (!(await consumeRateLimit(database, 'generate', user.id, { limit: 30, windowSeconds: 900 }))) {
      throw new HttpError(429, 'Reply generation limit reached. Wait 15 minutes before trying again.')
    }
    const body = await readJson(request)
    const conversationId = requiredString(body.conversationId, 'conversationId', 200)
    const brandId = requiredString(body.brandId, 'brandId', 200)
    requiredString(body.customerMessage)

    const conversationResult = await database.query('SELECT id, brand_id FROM conversations WHERE id = $1', [conversationId])
    const conversation = conversationResult.rows[0]
    if (!conversation) throw new HttpError(404, 'Conversation not found.')
    if (conversation.brand_id !== brandId) throw new HttpError(400, 'Brand does not match the selected conversation.')
    const { rows: latestMessages } = await database.query(`
      SELECT content FROM messages WHERE conversation_id = $1 AND sender = 'customer'
      ORDER BY created_at DESC, id DESC LIMIT 1`, [conversationId])
    const customerMessage = latestMessages[0]?.content
    if (!customerMessage) throw new HttpError(400, 'This conversation has no customer message to answer.')

    const [{ rows: brands }, { rows: entries }] = await Promise.all([
      database.query('SELECT id, name FROM brands WHERE id = $1', [brandId]),
      database.query(`SELECT id, brand_id, category, title, content, created_at, updated_at
                      FROM knowledge_entries WHERE brand_id = $1`, [brandId]),
    ])
    const brand = brands[0]
    if (!brand) throw new HttpError(404, 'Brand not found.')

    const outputFormat = ['chat', 'email', 'phone_script'].includes(body.outputFormat) ? body.outputFormat : 'chat'
    const intent = rankIntent(customerMessage)
    const retrievedContext = retrieveKnowledge(entries, customerMessage).map((entry) => ({
      ...entry,
      citation: `${brand.name} › ${entry.category} › ${entry.title} (policy updated ${new Date(entry.updated_at).toISOString().slice(0, 10)})`,
      sourceVersion: entry.updated_at,
    }))
    const evidence = assessEvidence(retrievedContext, intent)
    const contextText = formatContext(retrievedContext)
    const startedAt = Date.now()
    let telemetry = { model: null, latencyMs: null, promptTokens: null, completionTokens: null, estimatedCostUsd: null, providerError: null }
    let suggestedResponse
    if (!evidence.canDraft) {
      suggestedResponse = retrievedContext.length ? reviewRequiredResponse() : unsupportedResponse()
    } else {
      suggestedResponse = outOfPolicyResponse(retrievedContext, customerMessage)
      if (!suggestedResponse) {
        try {
          const generated = await generateWithAgentService(brand.name, customerMessage, retrievedContext, outputFormat)
          suggestedResponse = generated.suggestedResponse
          telemetry = { ...telemetry, ...generated }
        } catch (error) {
          telemetry = { ...telemetry, latencyMs: Date.now() - startedAt, providerError: error.message.slice(0, 500) }
          const { rows } = await database.query(`
            INSERT INTO ai_logs (conversation_id, customer_message, retrieved_context, ai_response, model, latency_ms, provider_error, decision_trace, output_format)
            VALUES ($1, $2, $3, NULL, $4, $5, $6, $7, $8) RETURNING id`,
          [conversationId, customerMessage, contextText, process.env.OPENROUTER_MODEL || null, telemetry.latencyMs, telemetry.providerError, JSON.stringify({ intent, evidence, citations: retrievedContext.map(({ id, citation, sourceVersion }) => ({ id, citation, sourceVersion })) }), outputFormat])
          const log = rows[0]
          return NextResponse.json({
            error: error.message,
            retrievedContext,
            logId: log.id,
            metadata: { brand: brand.name, conversationId, matchedCategories: retrievedContext.map((entry) => entry.category) },
          }, { status: error instanceof HttpError ? error.status : 503 })
        }
      }
    }

    const { rows } = await database.query(`
      INSERT INTO ai_logs (conversation_id, customer_message, retrieved_context, ai_response, model, latency_ms, prompt_tokens, completion_tokens, estimated_cost_usd, decision_trace, output_format)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [conversationId, customerMessage, contextText, suggestedResponse, telemetry.model, telemetry.latencyMs ?? Date.now() - startedAt, telemetry.promptTokens, telemetry.completionTokens, telemetry.estimatedCostUsd, JSON.stringify({ intent, evidence, citations: retrievedContext.map(({ id, citation, sourceVersion }) => ({ id, citation, sourceVersion })) }), outputFormat])
    const log = rows[0]
    return NextResponse.json({
      suggestedResponse,
      retrievedContext,
      logId: log.id,
      metadata: { brand: brand.name, conversationId, intent, evidence, outputFormat, matchedCategories: retrievedContext.map((entry) => entry.category), citations: retrievedContext.map((entry) => ({ id: entry.id, citation: entry.citation, sourceVersion: entry.sourceVersion })), model: telemetry.model, latencyMs: telemetry.latencyMs, promptTokens: telemetry.promptTokens, completionTokens: telemetry.completionTokens, estimatedCostUsd: telemetry.estimatedCostUsd },
    })
  })
}
