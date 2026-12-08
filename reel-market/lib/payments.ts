// Payment provider adapter supporting Monime (primary for Sierra Leone SLE), Orange Money, and Afrimoney.
// PAYMENT_MODE=mock approves instantly for development/demo testing.
// For live Monime checkout, set PAYMENT_MODE=monime, MONIME_API_KEY, and MONIME_SPACE_ID in .env.local / Vercel,
// and configure the Monime webhook to POST to /api/payments/webhook.
export type Provider = 'monime' | 'orange_money' | 'afrimoney'

export async function charge(p: { amount: number; provider: Provider; phone: string; reference: string; title?: string }) {
  if (process.env.PAYMENT_MODE === 'mock') return { ok: true as const }
  if (p.provider === 'monime' && process.env.MONIME_API_KEY && process.env.MONIME_SPACE_ID) {
    const res = await fetch('https://api.monime.io/v1/checkout-sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.MONIME_API_KEY}`,
        'Monime-Space-Id': process.env.MONIME_SPACE_ID,
        'Content-Type': 'application/json',
        'Idempotency-Key': p.reference,
      },
      body: JSON.stringify({
        name: p.title || 'Reel Market Video',
        reference: p.reference,
        lineItems: [{ name: p.title || 'Pay-Per-View Video', quantity: 1, price: { currency: 'SLE', value: Math.round(p.amount * 100) } }],
      }),
    })
    if (!res.ok) throw new Error('Monime payment initiation failed')
    return { ok: true as const }
  }
  throw new Error('Live payment provider not configured. Set PAYMENT_MODE=mock for testing or add MONIME_API_KEY.')
}
