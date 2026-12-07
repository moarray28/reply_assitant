import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Pool } from 'pg'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required. Set it in .env.local using the connection string from Supabase Dashboard > Connect.')
}

const pool = new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 10000 })
const files = ['supabase/schema.sql', 'supabase/seed.sql']

try {
  await pool.query('SELECT 1')
  for (const file of files) {
    const sql = await readFile(path.join(process.cwd(), file), 'utf8')
    await pool.query(sql)
    process.stdout.write(`Applied ${file}\n`)
  }
  process.stdout.write('Supabase schema and starter data are ready.\n')
} catch (error) {
  process.stderr.write(`Database setup failed (${error.code || 'UNKNOWN'}): ${error.message}\n`)
  process.exitCode = 1
} finally {
  await pool.end()
}
