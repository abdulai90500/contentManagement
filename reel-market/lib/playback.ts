import { createHmac, timingSafeEqual } from 'crypto'

// Short-lived signed playback/download tokens (10 min) bound to videoId + userId + kind.
const TTL_SECONDS = 60 * 10

function secret() {
  const s = process.env.AUTH_SECRET
  if (!s || s.length < 16) throw new Error('AUTH_SECRET missing')
  return s
}

const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('hex')

export type TokenKind = 'full' | 'preview' | 'download'

export function createPlaybackToken(videoId: string, userId: string, kind: TokenKind) {
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS
  const payload = `${videoId}.${userId}.${kind}.${exp}`
  return `${payload}.${sign(payload)}`
}

export function verifyPlaybackToken(token: string | null, videoId: string, userId: string, kind: TokenKind) {
  if (!token) return false
  const i = token.lastIndexOf('.')
  if (i < 0) return false
  const payload = token.slice(0, i), sig = token.slice(i + 1)
  const expected = sign(payload)
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false
  const [vid, uid, k, exp] = payload.split('.')
  return vid === videoId && uid === userId && k === kind && Number(exp) > Date.now() / 1000
}
