import { NextResponse } from 'next/server'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { retrieveKnowledge } from '@/lib/retrieval'
import { HttpError, withAuth } from '../../_lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withAuth(async ({ database }) => {
    const casesPath = path.join(process.cwd(), 'evaluation', 'test_cases.json')
    const cases = JSON.parse(await readFile(casesPath, 'utf8'))
    const { rows: brands } = await database.query('SELECT id, name FROM brands')
    const { rows: entries } = await database.query('SELECT id, brand_id AS "brandId", category, title, content FROM knowledge_entries')
    const byBrand = new Map(brands.map((brand) => [brand.name, entries.filter((entry) => entry.brandId === brand.id)]))
    const results = cases.filter((item) => item.input?.brand && item.expectedCategories)
      .map((item) => {
        const available = byBrand.get(item.input.brand)
        if (!available) return { id: item.id, title: item.title, brand: item.input.brand, expectedCategories: item.expectedCategories, matchedCategories: [], passes: false, reason: 'Brand is missing from the database.' }
        const matched = retrieveKnowledge(available, item.input.question)
        const categories = matched.map((entry) => entry.category)
        const forbiddenTerms = item.forbiddenTerms || []
        const foundForbiddenTerm = forbiddenTerms.some((term) => matched.some((entry) => entry.content.toLowerCase().includes(term.toLowerCase())))
        const passes = item.expectedCategories.every((category) => categories.includes(category))
          && item.expectedCategories.length === categories.length
          && !foundForbiddenTerm
        return { id: item.id, title: item.title, brand: item.input.brand, expectedCategories: item.expectedCategories, matchedCategories: categories, foundForbiddenTerm, passes }
      })
    const passed = results.filter((item) => item.passes).length
    return NextResponse.json({ total: results.length, passed, failed: results.length - passed, results })
  })
}
