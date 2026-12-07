'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { randomUUID, randomBytes, createHash } from 'crypto'
import { headers } from 'next/headers'
import { q } from './db'
import { requireRole, hashPassword, verifyPassword, createSession, destroySession } from './auth'
import { saveFile } from './storage'
import { charge, Provider } from './payments'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const fail = (path: string, e: unknown): never => redirect(`${path}${path.includes('?') ? '&' : '?'}error=` + encodeURIComponent(e instanceof Error ? e.message : String(e)))

const CREATOR_TYPES = ['content_creator', 'movie', 'youtuber'] as const

// Shared by public sign-up and admin "Add user". Returns user id, or throws a readable Error.
async function createUser(f: FormData, allowAdmin: boolean): Promise<string> {
  const email = s(f, 'email').toLowerCase(), password = s(f, 'password'), name = s(f, 'name')
  const username = s(f, 'username').toLowerCase().replace(/^@/, '')
  const type = s(f, 'type')                                   // viewer | content_creator | movie | youtuber | admin(admin only)
  const isCreator = (CREATOR_TYPES as readonly string[]).includes(type)
  const isAdmin = allowAdmin && type === 'admin'              // public sign-up can never create an admin
  const role = isAdmin ? 'admin' : isCreator ? 'creator' : 'viewer'
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 8 || !name) throw new Error('Valid name, email and 8+ char password required')
  if (!/^[a-z0-9_]{3,30}$/.test(username)) throw new Error('Username must be 3-30 letters, numbers or underscores')
  const nin = s(f, 'nin').toUpperCase().replace(/[\s-]/g, '')
  if (!isAdmin && !/^[A-Z0-9]{8,20}$/.test(nin)) throw new Error('A valid NIN (8-20 letters/numbers) is required')
  let channel = s(f, 'channel_url')
  if (type === 'youtuber' && channel && !/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(channel)) throw new Error('Enter a valid YouTube channel link')
  if (type !== 'youtuber') channel = ''
  const photo_file = await saveFile('avatars', f.get('photo'))
  const [u] = await q(`insert into users(email,username,password_hash,full_name,role,creator_type,nin,channel_url,photo_file)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict do nothing returning id`,
    [email, username, hashPassword(password), name, role, isCreator ? type : null, nin || null, channel || null, photo_file])
  if (!u) throw new Error('Email, username or NIN already registered')
  if (role === 'creator') await q('insert into creator_balances(creator_id) values ($1) on conflict do nothing', [u.id])
  return u.id
}

export async function signUp(f: FormData) {
  const type = s(f, 'type')
  const back = '/register?type=' + (type === 'admin' ? 'viewer' : type)
  if (s(f, 'password') !== s(f, 'confirm_password')) fail(back, 'Passwords do not match')
  let id = ''
  try { id = await createUser(f, false) } catch (e) { fail(back, e) }
  await createSession(id)
  redirect((CREATOR_TYPES as readonly string[]).includes(type) ? '/dashboard' : '/')
}

export async function adminAddUser(f: FormData) {
  const me = await requireRole('admin')
  let id = ''
  try { id = await createUser(f, true) } catch (e) { fail('/admin/add-user', e) }
  await q('insert into audit_logs(admin_id,action,target,details) values ($1,$2,$3,$4)', [me.id, 'user_created', id, `${s(f, 'email')} (${s(f, 'type')})`])
  redirect('/admin?added=1')
}

// ---------- Password reset ----------
const sha = (t: string) => createHash('sha256').update(t).digest('hex')

async function newResetLink(userId: string) {
  const token = randomBytes(32).toString('hex')
  await q("insert into password_resets(token_hash,user_id,expires_at) values ($1,$2,now() + interval '1 hour')", [sha(token), userId])
  const h = await headers()
  const origin = process.env.APP_URL || `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`
  return `${origin}/reset-password?token=${token}`
}

// Always answers the same way so nobody can discover which emails are registered.
export async function requestReset(f: FormData) {
  const email = s(f, 'email').toLowerCase()
  const [u] = await q("select id from users where email=$1 and status='active'", [email])
  let dev = ''
  if (u) {
    const link = await newResetLink(u.id)
    if (process.env.RESEND_API_KEY) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.RESET_FROM_EMAIL || 'Reel Market <onboarding@resend.dev>', to: email, subject: 'Reset your Reel Market password',
          html: `<p>Click to reset your password (valid 1 hour):</p><p><a href="${link}">${link}</a></p><p>If you did not ask for this, ignore this email.</p>` }),
      }).catch(() => {})
    } else if (process.env.NODE_ENV !== 'production') dev = '&dev_link=' + encodeURIComponent(link)   // local testing only
  }
  redirect('/forgot-password?sent=1' + dev)
}

export async function resetPassword(f: FormData) {
  const token = s(f, 'token'), password = s(f, 'password')
  if (password.length < 8) fail('/reset-password?token=' + token, 'Password must be 8+ characters')
  if (password !== s(f, 'confirm_password')) fail('/reset-password?token=' + token, 'Passwords do not match')
  const [r] = await q('update password_resets set used=true where token_hash=$1 and used=false and expires_at>now() returning user_id', [sha(token)])
  if (!r) fail('/reset-password?token=' + token, 'This reset link is invalid or expired')
  await q('update users set password_hash=$1 where id=$2', [hashPassword(password), r.user_id])
  await q('update password_resets set used=true where user_id=$1', [r.user_id])
  redirect('/login?msg=' + encodeURIComponent('Password changed. Please log in.'))
}

// Admin can generate a one-time link for a user (used when email sending is not configured).
export async function adminResetLink(f: FormData) {
  const me = await requireRole('admin')
  const id = s(f, 'id')
  const link = await newResetLink(id)
  await q('insert into audit_logs(admin_id,action,target) values ($1,$2,$3)', [me.id, 'password_reset_link', id])
  redirect('/admin?reset_link=' + encodeURIComponent(link))
}
export async function signIn(f: FormData) {
  const id = s(f, 'email').toLowerCase().replace(/^@/, '')
  const [u] = await q('select id,email,password_hash,status,role from users where email=$1 or lower(username)=$1', [id])
  if (!u || !verifyPassword(s(f, 'password'), u.password_hash)) fail('/login', 'Wrong email/username or password')
  if (u.status !== 'active') fail('/login', 'Account suspended')
  await createSession(u.id)
  if (u.role === 'admin') await q('insert into audit_logs(admin_id,action,target,details) values ($1,$2,$3,$4)', [u.id, 'admin_login', u.id, u.email])
  redirect(u.role === 'admin' ? '/admin' : u.role === 'creator' ? '/dashboard' : '/')
}

export async function signOut() { await destroySession(); redirect('/') }

export async function createVideo(f: FormData) {
  const me = await requireRole('creator')
  let id: string
  try {
    const video_file = await saveFile('videos', f.get('video'))
    const preview_file = await saveFile('previews', f.get('preview'))
    const thumbnail_file = await saveFile('thumbnails', f.get('thumbnail'))
    const [v] = await q(`insert into videos(creator_id,title,description,category_id,tags,price,allow_download,status,video_file,preview_file,thumbnail_file)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`, [
      me.id, s(f, 'title'), s(f, 'description'), Number(s(f, 'category')) || null,
      s(f, 'tags').split(',').map(t => t.trim().toLowerCase()).filter(Boolean),
      Math.max(0, Number(s(f, 'price')) || 0), f.get('allow_download') === 'on',
      s(f, 'visibility') === 'draft' ? 'draft' : 'pending',   // never 'published' from a creator
      video_file, preview_file, thumbnail_file])
    id = v.id
    await q('insert into video_costs(video_id,cost) values ($1,$2)', [id, Math.max(0, Number(s(f, 'cost')) || 0)])
  } catch (e) { return fail('/upload', e) }
  revalidatePath('/dashboard')
  redirect('/dashboard?uploaded=1')
}

// Charge first; only on success does complete_purchase split 95/5 atomically.
export async function buyVideo(f: FormData) {
  const me = await requireRole('viewer')
  const videoId = s(f, 'video_id'), provider = s(f, 'provider') as Provider
  if (!['orange_money', 'afrimoney'].includes(provider)) throw new Error('Invalid provider')
  const [v] = await q("select price from videos where id=$1 and status='published'", [videoId])
  if (!v) throw new Error('Video not found')
  const reference = 'RM-' + randomUUID()
  try { await charge({ amount: Number(v.price), provider, phone: s(f, 'phone'), reference }) }
  catch (e) { fail(`/video/${videoId}`, e) }
  try { await q('select complete_purchase($1,$2,$3,$4)', [videoId, me.id, reference, provider]) }
  catch (e) { fail(`/video/${videoId}`, (e as Error).message.includes('purchases_video_id_buyer_id_key') ? 'You already own this video' : e) }
  redirect('/library')
}

export async function setVideoStatus(f: FormData) {
  const me = await requireRole('admin')
  const status = s(f, 'status'), id = s(f, 'id')
  if (!['published', 'rejected', 'pending'].includes(status)) throw new Error('Bad status')
  await q('update videos set status=$1 where id=$2', [status, id])
  await q('insert into audit_logs(admin_id,action,target) values ($1,$2,$3)', [me.id, 'video_' + status, id])
  revalidatePath('/admin')
}

export async function setUserStatus(f: FormData) {
  const me = await requireRole('admin')
  const id = s(f, 'id'), status = s(f, 'status') === 'suspended' ? 'suspended' : 'active'
  if (id === me.id) throw new Error('Cannot change yourself')
  await q("update users set status=$1 where id=$2 and role<>'admin'", [status, id])
  await q('insert into audit_logs(admin_id,action,target) values ($1,$2,$3)', [me.id, 'user_' + status, id])
  revalidatePath('/admin')
}

export async function refund(f: FormData) {
  const me = await requireRole('admin')
  await q('select refund_transaction($1,$2)', [s(f, 'id'), me.id])
  revalidatePath('/admin')
}

export async function requestWithdrawal(f: FormData) {
  const me = await requireRole('creator')
  try { await q('select request_withdrawal($1,$2,$3,$4)', [me.id, Number(s(f, 'amount')), s(f, 'method'), s(f, 'account')]) }
  catch (e) { return fail('/dashboard', e) }
  revalidatePath('/dashboard')
}

export async function processWithdrawal(f: FormData) {
  const me = await requireRole('admin')
  await q('select process_withdrawal($1,$2,$3,$4)', [me.id, s(f, 'id'), s(f, 'approve') === '1', s(f, 'reference') || null])
  revalidatePath('/admin')
}

// Anyone logged in can like/comment. Reading likes and comments needs no login or purchase.
export async function toggleLike(f: FormData) {
  const me = await requireRole('viewer', 'creator', 'admin')
  const id = s(f, 'video_id')
  const del = await q('delete from likes where video_id=$1 and user_id=$2 returning 1', [id, me.id])
  if (!del.length) await q("insert into likes(video_id,user_id) select id,$2 from videos where id=$1 and status='published' on conflict do nothing", [id, me.id])
  revalidatePath(`/video/${id}`)
}

export async function addComment(f: FormData) {
  const me = await requireRole('viewer', 'creator', 'admin')
  const id = s(f, 'video_id'), body = s(f, 'body').slice(0, 1000)
  if (!body) return
  await q("insert into comments(video_id,user_id,body) select id,$2,$3 from videos where id=$1 and status='published'", [id, me.id, body])
  revalidatePath(`/video/${id}`)
}

export async function deleteComment(f: FormData) {
  const me = await requireRole('viewer', 'creator', 'admin')
  const id = s(f, 'id'), vid = s(f, 'video_id')
  await q("delete from comments where id=$1 and (user_id=$2 or $3='admin')", [id, me.id, me.role])
  if (me.role === 'admin') await q('insert into audit_logs(admin_id,action,target,details) values ($1,$2,$3,$4)', [me.id, 'comment_deleted', id, `video ${vid}`])
  revalidatePath(`/video/${vid}`)
}

export async function deleteVideo(f: FormData) {
  const me = await requireRole('creator', 'admin')
  const id = s(f, 'id')
  const [v] = await q("delete from videos where id=$1 and (creator_id=$2 or $3='admin') returning title", [id, me.id, me.role])
  if (me.role === 'admin' && v) await q('insert into audit_logs(admin_id,action,target,details) values ($1,$2,$3,$4)', [me.id, 'video_deleted', id, v.title])
  revalidatePath('/my-videos')
  revalidatePath('/dashboard')
  revalidatePath('/admin')
}

