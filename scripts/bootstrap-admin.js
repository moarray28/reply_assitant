import bcrypt from 'bcryptjs'
import { Pool } from 'pg'

const { DATABASE_URL, INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD } = process.env
if (!DATABASE_URL || !INITIAL_ADMIN_EMAIL || !INITIAL_ADMIN_PASSWORD || INITIAL_ADMIN_PASSWORD.startsWith('replace-')) {
  throw new Error('Set DATABASE_URL, INITIAL_ADMIN_EMAIL, and INITIAL_ADMIN_PASSWORD in .env.local before bootstrapping the first admin.')
}
if (INITIAL_ADMIN_PASSWORD.length < 12) throw new Error('INITIAL_ADMIN_PASSWORD must be at least 12 characters long.')
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(INITIAL_ADMIN_EMAIL)) throw new Error('INITIAL_ADMIN_EMAIL must be a valid email address.')

const pool = new Pool({ connectionString: DATABASE_URL })
try {
  const existing = await pool.query('SELECT id FROM agents LIMIT 1')
  if (existing.rowCount) throw new Error('An agent already exists. Create additional accounts from the admin page.')
  const passwordHash = await bcrypt.hash(INITIAL_ADMIN_PASSWORD, 12)
  await pool.query('INSERT INTO agents (email, password_hash, role) VALUES ($1, $2, $3)', [
    INITIAL_ADMIN_EMAIL.trim().toLowerCase(), passwordHash, 'admin',
  ])
  process.stdout.write(`Created initial admin account for ${INITIAL_ADMIN_EMAIL.trim().toLowerCase()}.\n`)
} finally {
  await pool.end()
}
