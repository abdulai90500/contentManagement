import { supabase, service, currentProfile } from '@/lib/supabase'
import { buyVideo } from '@/lib/actions'
import { notFound } from 'next/navigation'

export default async function VideoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params
  const { error } = await searchParams
  const sb = await supabase()
  const me = await currentProfile()
  const { data: v } = await sb.from('videos').select('*').eq('id', id).single()   // RLS: published, own, or admin
  if (!v) notFound()
  const { data: creator } = await sb.from('profiles').select('full_name').eq('id', v.creator_id).single()

  let owned = me?.role === 'admin' || me?.id === v.creator_id
  if (me && !owned) {
    const { data: p } = await sb.from('purchases').select('id').eq('video_id', id).eq('buyer_id', me.id).maybeSingle()
    owned = !!p
  }
  // Signed URLs are generated server-side, only for entitled users.
  const adm = service()
  const signed = async (path: string | null, download = false) =>
    path ? (await adm.storage.from('videos').createSignedUrl(path, 3600, download ? { download: true } : undefined)).data?.signedUrl : null
  const fullUrl = owned ? await signed(v.video_path) : null
  const dlUrl = owned && v.allow_download ? await signed(v.video_path, true) : null
  const previewUrl = v.preview_path ? sb.storage.from('previews').getPublicUrl(v.preview_path).data.publicUrl : null
  if (me && v.status === 'published') await adm.from('video_views').insert({ video_id: id, viewer_id: me.id })

  return (<div className="card">
    <h2>{v.title}</h2><small>by {creator?.full_name} · ${Number(v.price).toFixed(2)}</small>
    {fullUrl ? <video controls src={fullUrl} /> : previewUrl ? <><small>Free preview</small><video controls src={previewUrl} /></> : <p><small>No preview available.</small></p>}
    <p>{v.description}</p>
    {dlUrl && <a href={dlUrl}>⬇ Download</a>}
    {error && <p className="err">{error}</p>}
    {!owned && (me?.role === 'viewer' ? (
      <form action={buyVideo}>
        <input type="hidden" name="video_id" value={id} />
        <select name="provider"><option value="orange_money">Orange Money</option><option value="afrimoney">Afrimoney</option></select>
        <input name="phone" placeholder="Mobile money number" required />
        <button>Buy for ${Number(v.price).toFixed(2)}</button>
      </form>) : !me ? <p><a href="/login">Log in</a> as a viewer to buy.</p> : null)}
  </div>)
}
