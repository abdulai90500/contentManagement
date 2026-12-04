'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { randomUUID } from 'crypto'
import { q } from './db'
import { requireRole, hashPassword, verifyPassword, createSession, destroySession } from './auth'
import { saveFile } from './storage'
import { charge, Provider } from './payments'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const fail = (path: string, e: unknown): never => redirect(`${path}${path.includes('?') ? '&' : '?'}error=` + encodeURIComponent(e instanceof Error ? e.message : String(e)))

export async function signUp(f: FormData) {
  const email = s(f, 'email').toLowerCase(), password = s(f, 'password'), name = s(f, 'name')
  const role = s(f, 'role') === 'creator' ? 'creator' : 'viewer'   // admin can never be self-selected
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 8 || !name) fail('/register', 'Valid name, email and 8+ char password required')
  const [u] = await q('insert into users(email,password_hash,full_name,role) values ($1,$2,$3,$4) on conflict (email) do nothing returning id',
    [email, hashPassword(password), name, role])
  if (!u) fail('/register', 'Email already registered')
  if (role === 'creator') await q('insert into creator_balances(creator_id) values ($1) on conflict do nothing', [u.id])
  await createSession(u.id)
  redirect(role === 'creator' ? '/dashboard' : '/')
}

export async function signIn(f: FormData) {
  const [u] = await q('select id,password_hash,status,role from users where email=$1', [s(f, 'email').toLowerCase()])
  if (!u || !verifyPassword(s(f, 'password'), u.password_hash)) fail('/login', 'Wrong email or password')
  if (u.status !== 'active') fail('/login', 'Account suspended')
  await createSession(u.id)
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
  } catch (e) { return fail('/dashboard', e) }
  revalidatePath('/dashboard')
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
