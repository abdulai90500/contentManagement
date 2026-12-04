import { neon } from '@neondatabase/serverless'

// Run a parameterized query against Neon. Always pass user input via params, never string-concatenate.
export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const sql = neon(process.env.DATABASE_URL!)
  return (await sql.query(text, params as any[])) as T[]
}
