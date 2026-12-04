import { NextResponse } from 'next/server'
import { q } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Diagnostic only: reports whether config is present and tables exist. Never returns secret values.
export async function GET() {
  const out: Record<string, unknown> = {
    DATABASE_URL: process.env.DATABASE_URL ? 'set' : 'MISSING',
    AUTH_SECRET: (process.env.AUTH_SECRET?.length ?? 0) >= 16 ? 'set' : 'MISSING or too short (16+)',
  }
  try {
    const t = await q("select table_name from information_schema.tables where table_schema='public'")
    const have = t.map(r => r.table_name)
    out.database = 'connected'
    out.missing_tables = ['users', 'videos', 'categories', 'transactions', 'purchases', 'commissions', 'creator_balances', 'withdrawals', 'settings']
      .filter(n => !have.includes(n))
  } catch (e) {
    out.database = 'ERROR: ' + (e as Error).message.replace(/postgres(ql)?:\/\/\S+/g, '[url hidden]')
  }
  return NextResponse.json(out)
}
