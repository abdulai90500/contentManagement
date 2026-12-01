'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { randomUUID } from 'crypto'
import { supabase, service, requireRole } from './supabase'
import { charge, Provider } from './payments'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

export async function signUp(f: FormData) {
  const sb = await supabase()
  const role = s(f, 'role') === 'creator' ? 'creator' : 'viewer'
  const { error } = await sb.auth.signUp({
    email: s(f, 'email'), password: s(f, 'password'),
    options: { data: { full_name: s(f, 'name'), role } },
  })
  if (error) redirect('/register?error=' + encodeURIComponent(error.message))
  redirect(role === 'creator' ? '/dashboard' : '/')
}

export async function signIn(f: FormData) {
  const sb = await supabase()
  const { error } = await sb.auth.signInWithPassword({ email: s(f, 'email'), password: s(f, 'password') })
  if (error) redirect('/login?error=' + encodeURIComponent(error.message))
  redirect('/')
}

export async function signOut() {
  await (await supabase()).auth.signOut()
  redirect('/')
}

// Creator: create video record. Files are uploaded to Storage from the browser form via signed upload paths.
export async function createVideo(f: FormData) {
  const me = await requireRole('creator')
  const sb = await supabase()
  const id = randomUUID()
  const upload = async (bucket: string, file: FormDataEntryValue | null) => {
    if (!(file instanceof File) || file.size === 0) return null
    const path = `${me.id}/${id}-${file.name.replace(/[^\w.-]/g, '_')}`
    const { error } = await sb.storage.from(bucket).upload(path, file)
    if (error) throw new Error(error.message)
    return path
  }
  const video_path = await upload('videos', f.get('video'))
  const preview_path = await upload('previews', f.get('preview'))
  const thumb = await upload('thumbnails', f.get('thumbnail'))
  const thumbnail_url = thumb ? sb.storage.from('thumbnails').getPublicUrl(thumb).data.publicUrl : null
  const { error } = await sb.from('videos').insert({
    id, creator_id: me.id, title: s(f, 'title'), description: s(f, 'description'),
    category_id: Number(s(f, 'category')) || null,
    tags: s(f, 'tags').split(',').map(t => t.trim().toLowerCase()).filter(Boolean),
    price: Math.max(0, Number(s(f, 'price')) || 0),
    allow_download: f.get('allow_download') === 'on',
    status: s(f, 'visibility') === 'draft' ? 'draft' : 'pending',   // never 'published' from creator
    video_path, preview_path, thumbnail_url,
  })
  if (error) throw new Error(error.message)
  await sb.from('video_costs').insert({ video_id: id, cost: Math.max(0, Number(s(f, 'cost')) || 0) })
  revalidatePath('/dashboard')
}

// Purchase: charge -> on success the DB function splits 95/5 atomically. Failures create no earnings.
export async function buyVideo(f: FormData) {
  const me = await requireRole('viewer')
  const videoId = s(f, 'video_id')
  const provider = s(f, 'provider') as Provider
  if (!['orange_money', 'afrimoney'].includes(provider)) throw new Error('Invalid provider')
  const sb = await supabase()
  const { data: v } = await sb.from('public_videos').select('price').eq('id', videoId).single()
  if (!v) throw new Error('Video not found')
  const reference = 'RM-' + randomUUID()
  try {
    await charge({ amount: Number(v.price), provider, phone: s(f, 'phone'), reference })
  } catch (e) {
    redirect(`/video/${videoId}?error=` + encodeURIComponent((e as Error).message))
  }
  const { error } = await service().rpc('complete_purchase', {
    p_video: videoId, p_buyer: me.id, p_reference: reference, p_provider: provider,
  })
  if (error) redirect(`/video/${videoId}?error=` + encodeURIComponent(error.message))
  redirect('/library')
}

export async function setVideoStatus(f: FormData) {
  const me = await requireRole('admin')
  const status = s(f, 'status'), id = s(f, 'id')
  if (!['published', 'rejected', 'pending'].includes(status)) throw new Error('Bad status')
  const sb = await supabase()
  await sb.from('videos').update({ status }).eq('id', id)
  await sb.from('audit_logs').insert({ admin_id: me.id, action: 'video_' + status, target: id })
  revalidatePath('/admin')
}

export async function setUserStatus(f: FormData) {
  const me = await requireRole('admin')
  const id = s(f, 'id'), status = s(f, 'status') === 'suspended' ? 'suspended' : 'active'
  if (id === me.id) throw new Error('Cannot change yourself')
  const sb = await supabase()
  await sb.from('profiles').update({ status }).eq('id', id)
  await sb.from('audit_logs').insert({ admin_id: me.id, action: 'user_' + status, target: id })
  revalidatePath('/admin')
}

export async function refund(f: FormData) {
  await requireRole('admin')
  const { error } = await (await supabase()).rpc('refund_transaction', { p_tx: s(f, 'id') })
  if (error) throw new Error(error.message)
  revalidatePath('/admin')
}

export async function requestWithdrawal(f: FormData) {
  await requireRole('creator')
  const { error } = await (await supabase()).rpc('request_withdrawal', {
    p_amount: Number(s(f, 'amount')), p_method: s(f, 'method'), p_account: s(f, 'account'),
  })
  if (error) redirect('/dashboard?error=' + encodeURIComponent(error.message))
  revalidatePath('/dashboard')
}

export async function processWithdrawal(f: FormData) {
  await requireRole('admin')
  const { error } = await (await supabase()).rpc('process_withdrawal', {
    p_id: s(f, 'id'), p_approve: s(f, 'approve') === '1', p_reference: s(f, 'reference') || null,
  })
  if (error) throw new Error(error.message)
  revalidatePath('/admin')
}
