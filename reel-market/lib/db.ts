import { neon } from '@neondatabase/serverless'

// Run a parameterized query against Neon with retry for cold starts / brief network drops.
// Always pass user input via params, never string-concatenate.
export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const sql = neon(process.env.DATABASE_URL!)
  let lastErr: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return (await sql.query(text, params as any[])) as T[]
    } catch (e) {
      lastErr = e
      const msg = e instanceof Error ? e.message : String(e)
      if (!msg.includes('fetch failed') && !msg.includes('ECONNRESET') && !msg.includes('ETIMEDOUT')) throw e
      if (attempt < 2) await new Promise(r => setTimeout(r, 800 * (attempt + 1)))
    }
  }
  throw lastErr
}

// Platform commission rate from settings (e.g. 0.03 = 3%).
export async function commissionRate(): Promise<number> {
  const [r] = await q('select value from settings where key=$1', ['commission_rate'])
  return Number(r?.value ?? 0.03)
}
export const pct = (rate: number) => Math.round(rate * 1000) / 10 + '%'
