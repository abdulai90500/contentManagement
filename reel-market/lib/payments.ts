// Payment provider adapter. PAYMENT_MODE=mock approves instantly (dev only).
// For production implement orange/afrimoney: initiate a charge, then finalize
// ONLY from the verified webhook (app/api/payments/webhook), never from the client.
export type Provider = 'orange_money' | 'afrimoney'

export async function charge(_p: { amount: number; provider: Provider; phone: string; reference: string }) {
  if (process.env.PAYMENT_MODE === 'mock') return { ok: true as const }
  throw new Error('Real payment provider not configured. Add API credentials and implement charge().')
}
