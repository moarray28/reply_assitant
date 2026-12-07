import { NextResponse } from 'next/server'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { retrieveKnowledge } from '@/lib/retrieval'
import { HttpError, withAuth } from '../../_lib/http'

export const dynamic = 'force-dynamic'

export async function GET(request) {
  return withAuth(async ({ database }) => {
    const brandId = new URL(request.url).searchParams.get('brandId')
    if (!brandId) throw new HttpError(400, 'brandId is required.')
    const [{ rows: brands }, { rows: entries }] = await Promise.all([
      database.query('SELECT id, name FROM brands WHERE id = $1', [brandId]),
      database.query('SELECT id, category, title, content FROM knowledge_entries WHERE brand_id = $1', [brandId]),
    ])
    const brand = brands[0]
    if (!brand) throw new HttpError(404, 'Brand not found.')
    const casesPath = path.join(process.cwd(), 'evaluation', 'test_cases.json')
    const cases = JSON.parse(await readFile(casesPath, 'utf8'))
    const preview = cases.filter((item) => item.input?.brand === brand.name && item.expectedCategories)
      .map((item) => {
        const matched = retrieveKnowledge(entries, item.input.question)
        const categories = matched.map((entry) => entry.category)
        const expected = item.expectedCategories
        const forbiddenTerms = item.forbiddenTerms || []
        const foundForbiddenTerm = forbiddenTerms.some((term) => matched.some((entry) => entry.content.toLowerCase().includes(term.toLowerCase())))
        const passes = expected.every((category) => categories.includes(category))
          && expected.length === categories.length
          && !foundForbiddenTerm
        return { id: item.id, title: item.title, question: item.input.question, expectedCategories: expected, matchedCategories: categories, foundForbiddenTerm, passes }
      })
    return NextResponse.json({ brand: brand.name, preview })
  })
}
