import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { buyVideo } from '@/lib/actions'
import { notFound } from 'next/navigation'

export default async function VideoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params
  const { error } = await searchParams
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const me = await currentUser()
  const [v] = await q('select v.*, u.full_name as creator_name from videos v join users u on u.id=v.creator_id where v.id=$1', [id])
  const privileged = !!me && !!v && (me.role === 'admin' || me.id === v.creator_id)
  if (!v || (v.status !== 'published' && !privileged)) notFound()

  let owned = privileged
  if (me && !owned) owned = (await q('select 1 from purchases where video_id=$1 and buyer_id=$2', [id, me.id])).length > 0
  if (me && v.status === 'published') await q('insert into video_views(video_id,viewer_id) values ($1,$2)', [id, me.id])

  return (<div className="card">
    <h2>{v.title}</h2><small>by {v.creator_name} · ${Number(v.price).toFixed(2)}</small>
    {owned && v.video_file ? <video controls src={`/api/file/${id}/full`} />
      : v.preview_file ? <><small>Free preview</small><video controls src={`/api/file/${id}/preview`} /></>
      : <p><small>No preview available.</small></p>}
    <p>{v.description}</p>
    {owned && v.allow_download && <a href={`/api/file/${id}/download`}>⬇ Download</a>}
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
