import { readFile, writeFile } from 'node:fs/promises'
import { knowledgeByBrand } from '../src/data/mockData.js'
import { assessEvidence, rankIntent, retrieveKnowledge } from '../src/lib/retrieval.js'

const { cases } = JSON.parse(await readFile(new URL('../evaluation/labeled_cases.json', import.meta.url), 'utf8'))
const results = cases.map((item) => {
  const brandId = item.brand === 'GlowCare' ? 'brand-glowcare' : 'brand-purebottle'
  const entries = knowledgeByBrand[brandId]
  const matched = retrieveKnowledge(entries, item.question)
  const intent = rankIntent(item.question)
  const decision = assessEvidence(matched, intent)
  const categories = [...new Set(matched.map((entry) => entry.category))].sort()
  const expected = [...item.expectedCategories].sort()
  return {
    id: item.id,
    split: item.split,
    riskLabel: item.riskLabel,
    retrievalCorrect: JSON.stringify(categories) === JSON.stringify(expected),
    abstentionCorrect: decision.canDraft === !item.expectedAbstain,
    expectedAbstain: item.expectedAbstain,
    actualAbstain: !decision.canDraft,
    matchedCategories: categories,
    reasons: decision.reasons,
  }
})

function summarize(rows) {
  const count = rows.length
  const retrieval = rows.filter((row) => row.retrievalCorrect).length
  const abstention = rows.filter((row) => row.abstentionCorrect).length
  const trueAbstain = rows.filter((row) => row.expectedAbstain && row.actualAbstain).length
  const falseAbstain = rows.filter((row) => row.expectedAbstain && !row.actualAbstain).length
  return {
    cases: count,
    retrievalExactMatch: count ? retrieval / count : null,
    abstentionAccuracy: count ? abstention / count : null,
    expectedAbstainCases: trueAbstain + falseAbstain,
    correctAbstentions: trueAbstain,
    missedAbstentions: falseAbstain,
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  dataset: 'evaluation/labeled_cases.json',
  note: 'Offline deterministic keyword/intent baseline only. Does not call OpenRouter and does not evaluate generated prose, semantic embeddings, pgvector, or human labels.',
  overall: summarize(results),
  heldOut: summarize(results.filter((row) => row.split === 'held_out')),
  byRisk: Object.fromEntries([...new Set(results.map((row) => row.riskLabel))].map((risk) => [risk, summarize(results.filter((row) => row.riskLabel === risk))])),
  failures: results.filter((row) => !row.retrievalCorrect || !row.abstentionCorrect),
}
const output = new URL('../evaluation/offline_report.json', import.meta.url)
await writeFile(output, `${JSON.stringify(report, null, 2)}\n`)
console.log(JSON.stringify({
  generatedAt: report.generatedAt,
  cases: report.overall.cases,
  overall: {
    retrievalExactMatch: report.overall.retrievalExactMatch,
    abstentionAccuracy: report.overall.abstentionAccuracy,
  },
  heldOut: {
    cases: report.heldOut.cases,
    retrievalExactMatch: report.heldOut.retrievalExactMatch,
    abstentionAccuracy: report.heldOut.abstentionAccuracy,
  },
  failureCount: report.failures.length,
  detailsFile: 'evaluation/offline_report.json',
}, null, 2))
