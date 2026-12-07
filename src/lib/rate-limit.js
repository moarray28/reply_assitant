import { createHash } from 'node:crypto'

let callsUntilCleanup = 0

export async function consumeRateLimit(database, scope, identity, { limit, windowSeconds }) {
  const digest = createHash('sha256').update(`${scope}:${identity}`).digest('hex')
  const { rows } = await database.query(`
    INSERT INTO rate_limit_buckets (bucket_key, request_count, window_started_at)
    VALUES ($1, 1, NOW())
    ON CONFLICT (bucket_key) DO UPDATE SET
      request_count = CASE
        WHEN rate_limit_buckets.window_started_at < NOW() - ($2 * INTERVAL '1 second') THEN 1
        ELSE rate_limit_buckets.request_count + 1
      END,
      window_started_at = CASE
        WHEN rate_limit_buckets.window_started_at < NOW() - ($2 * INTERVAL '1 second') THEN NOW()
        ELSE rate_limit_buckets.window_started_at
      END
    RETURNING request_count`, [digest, windowSeconds])

  callsUntilCleanup += 1
  if (callsUntilCleanup >= 100) {
    callsUntilCleanup = 0
    await database.query("DELETE FROM rate_limit_buckets WHERE window_started_at < NOW() - INTERVAL '1 day'").catch(() => {})
  }
  return rows[0].request_count <= limit
}
