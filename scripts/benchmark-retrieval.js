import { readFile, writeFile } from 'node:fs/promises'
import { Pool } from 'pg'
import { hybridRetrieve, retrieveKnowledge } from '../src/lib/retrieval.js'

const { cases } = JSON.parse(await readFile(new URL('../evaluation/labeled_cases.json', import.meta.url), 'utf8'))
const databaseUrl = process.env.DATABASE_URL
const serviceUrl = process.env.AGENT_SERVICE_URL
const serviceToken = process.env.AGENT_SERVICE_TOKEN
const configuredThreshold = Number(process.env.PGVECTOR_MIN_SIMILARITY || 0.35)
const similarityThreshold = Number.isFinite(configuredThreshold) ? Math.max(0, Math.min(1, configuredThreshold)) : 0.35
if (!databaseUrl || !serviceUrl || !serviceToken || serviceToken.startsWith('replace-')) throw new Error('Set DB and Python agent service configuration in .env.local.')

const pool = new Pool({ connectionString: databaseUrl, max: 2, connectionTimeoutMillis: 10000 })
try {
  const [{ rows: brands }, { rows: entries }, { rows: indexed }] = await Promise.all([
    pool.query('SELECT id, name FROM brands'),
    pool.query('SELECT id, brand_id, category, title, content FROM knowledge_entries'),
    pool.query(`SELECT COUNT(*)::int AS count
      FROM knowledge_entry_embeddings e
      JOIN knowledge_entries k ON k.id = e.policy_id AND k.brand_id = e.brand_id
      WHERE e.content_hash = encode(digest(k.category || ' — ' || k.title || E'\\n' || k.content, 'sha256'), 'hex')`),
  ])
  const brandIds = new Map(brands.map((brand) => [brand.name, brand.id]))
  if (!indexed[0].count) throw new Error('No policy vectors are indexed yet. Run npm run embeddings:index first.')
  const caseVectors = []
  for (let offset = 0; offset < cases.length; offset += 100) {
    const batch = cases.slice(offset, offset + 100)
    const response = await fetch(new URL('/embed', serviceUrl), {
      method: 'POST', signal: AbortSignal.timeout(40000),
      headers: { 'Content-Type': 'application/json', 'X-Internal-Token': serviceToken },
      body: JSON.stringify({ texts: batch.map((item) => item.question) }),
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new Error(payload?.detail || `Embedding service returned HTTP ${response.status}.`)
    if (payload?.dimensions !== 1536 || !Array.isArray(payload.embeddings) || payload.embeddings.length !== batch.length) throw new Error('Embedding provider returned an unexpected vector count or dimension.')
    caseVectors.push(...payload.embeddings)
  }

  const results = []
  for (let index = 0; index < cases.length; index += 1) {
    const item = cases[index]
    const brandId = brandIds.get(item.brand)
    if (!brandId) throw new Error(`Brand ${item.brand} is missing from the connected database.`)
    const brandEntries = entries.filter((entry) => entry.brand_id === brandId)
    const keyword = retrieveKnowledge(brandEntries, item.question).slice(0, 8)
    const vector = `[${caseVectors[index].join(',')}]`
    const { rows: semanticRows } = await pool.query(`
      SELECT k.id, k.brand_id, k.category, k.title, k.content,
             1 - (e.embedding <=> $2::vector) AS similarity
      FROM knowledge_entry_embeddings e
      JOIN knowledge_entries k ON k.id = e.policy_id AND k.brand_id = e.brand_id
      WHERE e.brand_id = $1
        AND e.content_hash = encode(digest(k.category || ' — ' || k.title || E'\\n' || k.content, 'sha256'), 'hex')
        AND 1 - (e.embedding <=> $2::vector) >= $3
      ORDER BY e.embedding <=> $2::vector
      LIMIT 3`, [brandId, vector, similarityThreshold])
    const hybrid = hybridRetrieve(keyword, semanticRows)
    const expected = [...item.expectedCategories].sort()
    const categoryMatch = (rows) => JSON.stringify([...new Set(rows.map((row) => row.category))].sort()) === JSON.stringify(expected)
    results.push({
      id: item.id, split: item.split,
      keywordExact: categoryMatch(keyword),
      pgvectorExact: categoryMatch(semanticRows),
      hybridExact: categoryMatch(hybrid),
      expectedAbstain: item.expectedAbstain,
      keywordCategories: [...new Set(keyword.map((row) => row.category))].sort(),
      pgvectorCategories: [...new Set(semanticRows.map((row) => row.category))].sort(),
      hybridCategories: [...new Set(hybrid.map((row) => row.category))].sort(),
      vectorSimilarities: semanticRows.map(({ category, similarity }) => ({ category, similarity: Number(similarity) })),
    })
  }
  const summarize = (key, rows) => ({ cases: rows.length, exactCategoryMatch: rows.length ? rows.filter((row) => row[key]).length / rows.length : null })
  const report = {
    generatedAt: new Date().toISOString(),
    dataset: 'evaluation/labeled_cases.json',
    indexedPolicies: indexed[0].count,
    note: 'Retrieval-only comparison against fictional intent/category labels. Does not evaluate answer quality or user outcomes.',
    overall: {
      keyword: summarize('keywordExact', results),
      pgvector: summarize('pgvectorExact', results),
      hybrid: summarize('hybridExact', results),
    },
    heldOut: {
      keyword: summarize('keywordExact', results.filter((row) => row.split === 'held_out')),
      pgvector: summarize('pgvectorExact', results.filter((row) => row.split === 'held_out')),
      hybrid: summarize('hybridExact', results.filter((row) => row.split === 'held_out')),
    },
    failures: results.filter((row) => !row.keywordExact || !row.pgvectorExact || !row.hybridExact),
  }
  await writeFile(new URL('../evaluation/retrieval_benchmark.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`)
  console.log(JSON.stringify({
    generatedAt: report.generatedAt,
    indexedPolicies: report.indexedPolicies,
    similarityThreshold,
    overall: report.overall,
    heldOut: report.heldOut,
    detailsFile: 'evaluation/retrieval_benchmark.json',
  }, null, 2))
} finally {
  await pool.end()
}
