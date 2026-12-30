import { scryptSync, randomBytes, timingSafeEqual, createHmac } from 'crypto'
import { cookies } from 'next/headers'
import { q } from './db'

export type User = { id: string; email: string; username?: string | null; full_name: string; photo_file?: string | null; role: 'admin' | 'creator' | 'viewer'; creator_type?: string | null; status: string; identity_status?: 'unverified' | 'pending' | 'verified' | 'rejected' }

const COOKIE = 'rm_session'
const MAX_AGE = 60 * 60 * 24 * 7

export function hashPassword(pw: string) {
  const salt = randomBytes(16).toString('hex')
  return salt + ':' + scryptSync(pw, salt, 64).toString('hex')
}
export function verifyPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const a = Buffer.from(hash, 'hex'), b = scryptSync(pw, salt, 64)
  return a.length === b.length && timingSafeEqual(a, b)
}

const secret = () => {
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 16) throw new Error('AUTH_SECRET missing (16+ chars) in .env.local')
  return process.env.AUTH_SECRET
}
const sign = (p: string) => createHmac('sha256', secret()).update(p).digest('hex')

export async function createSession(userId: string) {
  const payload = `${userId}.${Math.floor(Date.now() / 1000) + MAX_AGE}`
  ;(await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE,
  })
}
export async function destroySession() { (await cookies()).delete(COOKIE) }

// Returns the logged-in, active user or null. Invalid/expired sessions or missing AUTH_SECRET are treated as logged out.
export async function currentUser(): Promise<User | null> {
  try {
    if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 16) return null
    const token = (await cookies()).get(COOKIE)?.value
    if (!token) return null
    const i = token.lastIndexOf('.')
    if (i <= 0) return null
    const payload = token.slice(0, i), sig = token.slice(i + 1)
    const expected = sign(payload)
    if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null
    const [id, exp] = payload.split('.')
    if (!id || !Number.isFinite(Number(exp)) || Number(exp) < Date.now() / 1000) return null
    const rows = await q<User>('select id,email,username,full_name,photo_file,role,creator_type,status,identity_status from users where id=$1', [id])
    return rows[0]?.status === 'active' ? rows[0] : null
  } catch {
    return null
  }
}

export async function requireRole(...roles: User['role'][]) {
  const u = await currentUser()
  if (!u || !roles.includes(u.role)) throw new Error('Forbidden')
  return u
}

export async function requireVerifiedCreator() {
  const u = await requireRole('creator')
  if (u.identity_status !== 'verified') throw new Error('Identity verification is required before you can use creator features')
  return u
}
