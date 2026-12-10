import { NextResponse } from 'next/server'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { assessEvidence, rankIntent, retrieveKnowledge } from '@/lib/retrieval'
import { HttpError, withAuth } from '../../_lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withAuth(async ({ database }) => {
    const casesPath = path.join(process.cwd(), 'evaluation', 'labeled_cases.json')
    const cases = JSON.parse(await readFile(casesPath, 'utf8'))
    const { rows: brands } = await database.query('SELECT id, name FROM brands')
    const { rows: entries } = await database.query('SELECT id, brand_id AS "brandId", category, title, content FROM knowledge_entries')
    const byBrand = new Map(brands.map((brand) => [brand.name, entries.filter((entry) => entry.brandId === brand.id)]))
    const results = cases.filter((item) => item.brand && item.expectedCategories)
      .map((item) => {
        const available = byBrand.get(item.brand)
        if (!available) return { id: item.id, brand: item.brand, expectedCategories: item.expectedCategories, matchedCategories: [], retrievalPass: false, abstentionPass: false, reason: 'Brand is missing from the database.' }
        const matched = retrieveKnowledge(available, item.question)
        const categories = [...new Set(matched.map((entry) => entry.category))].sort()
        const expected = [...item.expectedCategories].sort()
        const retrievalPass = JSON.stringify(categories) === JSON.stringify(expected)
        const abstentionPass = assessEvidence(matched, rankIntent(item.question)).canDraft === !item.expectedAbstain
        return { id: item.id, split: item.split, riskLabel: item.riskLabel, brand: item.brand, expectedCategories: expected, matchedCategories: categories, retrievalPass, abstentionPass, passes: retrievalPass && abstentionPass }
      })
    const passed = results.filter((item) => item.passes).length
    const heldOut = results.filter((item) => item.split === 'held_out')
    return NextResponse.json({
      total: results.length,
      passed,
      failed: results.length - passed,
      retrievalExactMatch: results.filter((item) => item.retrievalPass).length / Math.max(1, results.length),
      abstentionAccuracy: results.filter((item) => item.abstentionPass).length / Math.max(1, results.length),
      heldOut: {
        total: heldOut.length,
        retrievalExactMatch: heldOut.filter((item) => item.retrievalPass).length / Math.max(1, heldOut.length),
        abstentionAccuracy: heldOut.filter((item) => item.abstentionPass).length / Math.max(1, heldOut.length),
      },
      results: results.filter((item) => !item.passes).slice(0, 20),
    })
  })
}
