import pg from 'pg'

const { Pool } = pg

let pool

export function getPool() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required. Copy the Supabase PostgreSQL connection string into .env.local.')
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 8,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    })
  }
  return pool
}
