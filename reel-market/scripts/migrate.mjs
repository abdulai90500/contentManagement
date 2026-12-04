import { readFileSync } from 'fs'
import { neon } from '@neondatabase/serverless'

// Minimal .env.local loader (no extra dependency)
try {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2]
  }
} catch {}
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL missing in .env.local'); process.exit(1) }

const sql = neon(process.env.DATABASE_URL)
const parts = readFileSync('neon/schema.sql', 'utf8').split(/^-- ---\s*$/m).map(s => s.trim()).filter(Boolean)
for (const [i, stmt] of parts.entries()) {
  await sql.query(stmt)
  console.log(`ok ${i + 1}/${parts.length}`)
}
console.log('Migration complete.')
