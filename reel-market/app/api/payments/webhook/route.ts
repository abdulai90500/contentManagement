import { NextRequest, NextResponse } from 'next/server'
import { q } from '@/lib/db'

// Template for real Orange Money / Afrimoney callbacks.
// Verify the provider signature, then finalize the sale. Failed payments credit nothing.
export async function POST(req: NextRequest) {
  if (req.headers.get('x-webhook-secret') !== process.env.PAYMENT_WEBHOOK_SECRET)
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const b = await req.json() as { status: string; reference: string; video_id: string; buyer_id: string; provider: string }
  if (b.status !== 'success') return NextResponse.json({ ok: true })
  try {
    await q('select complete_purchase($1,$2,$3,$4)', [b.video_id, b.buyer_id, b.reference, b.provider])
    return NextResponse.json({ ok: true })
  } catch (e) {
    // unique(reference) makes provider retries idempotent
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 409 })
  }
}
