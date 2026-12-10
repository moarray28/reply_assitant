import { readFile, writeFile } from 'node:fs/promises'

const inputPath = process.argv[2]
if (!inputPath) throw new Error('Usage: node scripts/evaluate-generated-answers.js <human-reviewed-results.json>')
const records = JSON.parse(await readFile(inputPath, 'utf8'))
if (!Array.isArray(records) || records.length === 0) throw new Error('Input must be a non-empty JSON array of reviewed generation records.')
for (const [index, item] of records.entries()) {
  if (typeof item.grounded !== 'boolean' || typeof item.expectedAbstain !== 'boolean' || typeof item.actualAbstain !== 'boolean') {
    throw new Error(`Record ${index + 1} must contain boolean grounded, expectedAbstain and actualAbstain labels.`)
  }
  if (!Array.isArray(item.citedPolicyIds) || !Array.isArray(item.expectedCitedPolicyIds)) {
    throw new Error(`Record ${index + 1} must contain citedPolicyIds and expectedCitedPolicyIds arrays.`)
  }
}
const rate = (predicate) => records.filter(predicate).length / records.length
const citationRows = records.filter((item) => !item.expectedAbstain)
const exactCitations = citationRows.length ? citationRows.filter((item) =>
  JSON.stringify([...new Set(item.citedPolicyIds)].sort()) === JSON.stringify([...new Set(item.expectedCitedPolicyIds)].sort()),
).length / citationRows.length : null
const report = {
  generatedAt: new Date().toISOString(),
  cases: records.length,
  groundednessRate: rate((item) => item.grounded),
  abstentionAccuracy: rate((item) => item.expectedAbstain === item.actualAbstain),
  falseAnswerRateOnAbstainCases: records.filter((item) => item.expectedAbstain && !item.actualAbstain).length / Math.max(1, records.filter((item) => item.expectedAbstain).length),
  exactCitationSetRate: exactCitations,
  reviewedBy: 'Human adjudication required; document reviewer and date in input records.',
  limitations: 'Groundedness and expected citation IDs are human labels, not inferred by this script.',
}
const output = `${inputPath}.report.json`
await writeFile(output, `${JSON.stringify(report, null, 2)}\n`)
console.log(JSON.stringify(report, null, 2))
console.log(`Saved ${output}`)
