import { NextRequest, NextResponse } from 'next/server'
import { service } from '@/lib/supabase'

// Template for real Orange Money / Afrimoney callbacks.
// Verify the provider signature, then finalize the sale. Failed payments just return 200 and credit nothing.
export async function POST(req: NextRequest) {
  if (req.headers.get('x-webhook-secret') !== process.env.PAYMENT_WEBHOOK_SECRET)
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const b = await req.json() as { status: string; reference: string; video_id: string; buyer_id: string; provider: string }
  if (b.status !== 'success') return NextResponse.json({ ok: true })
  const { error } = await service().rpc('complete_purchase', {
    p_video: b.video_id, p_buyer: b.buyer_id, p_reference: b.reference, p_provider: b.provider,
  })
  // unique(reference) makes retries idempotent
  return NextResponse.json({ ok: !error, error: error?.message })
}
