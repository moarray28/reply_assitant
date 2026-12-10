import { createHash } from 'node:crypto'
import { Pool } from 'pg'

const databaseUrl = process.env.DATABASE_URL
const serviceUrl = process.env.AGENT_SERVICE_URL
const serviceToken = process.env.AGENT_SERVICE_TOKEN
const model = process.env.OPENROUTER_EMBEDDING_MODEL || 'openai/text-embedding-3-small'
if (!databaseUrl || !serviceUrl || !serviceToken || serviceToken.startsWith('replace-')) {
  throw new Error('Set DATABASE_URL, AGENT_SERVICE_URL, and AGENT_SERVICE_TOKEN in .env.local before indexing.')
}

const pool = new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 10000 })
const endpoint = new URL('/embed', serviceUrl)
try {
  const { rows } = await pool.query(`
    SELECT id, brand_id, category, title, content
    FROM knowledge_entries
    ORDER BY brand_id, category, title`)
  if (!rows.length) {
    console.log('No policies found to index.')
    process.exit(0)
  }
  let indexed = 0
  for (let offset = 0; offset < rows.length; offset += 50) {
    const batch = rows.slice(offset, offset + 50)
    const texts = batch.map((row) => `${row.category} — ${row.title}\n${row.content}`)
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: AbortSignal.timeout(35000),
      headers: { 'Content-Type': 'application/json', 'X-Internal-Token': serviceToken },
      body: JSON.stringify({ texts }),
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new Error(payload?.detail || `Embedding service returned HTTP ${response.status}.`)
    if (payload?.dimensions !== 1536 || payload.embeddings?.length !== batch.length) throw new Error('Embedding dimensions/count did not match requested policy batch.')
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      for (let index = 0; index < batch.length; index += 1) {
        const row = batch[index]
        const hash = createHash('sha256').update(texts[index]).digest('hex')
        const vector = `[${payload.embeddings[index].join(',')}]`
        await client.query(`
          INSERT INTO knowledge_entry_embeddings (policy_id, brand_id, content_hash, embedding, embedding_model, indexed_at)
          VALUES ($1, $2, $3, $4::vector, $5, NOW())
          ON CONFLICT (policy_id) DO UPDATE SET brand_id = EXCLUDED.brand_id,
            content_hash = EXCLUDED.content_hash, embedding = EXCLUDED.embedding,
            embedding_model = EXCLUDED.embedding_model, indexed_at = NOW()`,
        [row.id, row.brand_id, hash, vector, payload.model || model])
      }
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release()
    }
    indexed += batch.length
    console.log(`Indexed ${indexed}/${rows.length} policies.`)
  }
} finally {
  await pool.end()
}
