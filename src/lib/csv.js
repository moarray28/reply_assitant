export function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index += 1 }
      else if (char === '"') quoted = false
      else field += char
    } else if (char === '"' && field.length === 0) quoted = true
    else if (char === ',') { row.push(field); field = '' }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      row.push(field); field = ''
      if (row.some((value) => value.trim())) rows.push(row)
      row = []
    } else field += char
  }
  if (quoted) throw new Error('CSV contains an unclosed quoted field.')
  row.push(field)
  if (row.some((value) => value.trim())) rows.push(row)
  if (!rows.length) throw new Error('CSV is empty.')
  const headers = rows[0].map((value) => value.trim().toLowerCase())
  if (!['category', 'title', 'content'].every((header) => headers.includes(header))) {
    throw new Error('CSV must have category, title, and content columns.')
  }
  return rows.slice(1).map((values, rowIndex) => Object.fromEntries(headers.map((header, index) => [header, (values[index] || '').trim()]).concat([['rowNumber', rowIndex + 2]])))
}

export function encodeCsvCell(value) {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}
