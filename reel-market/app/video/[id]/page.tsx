import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { buyVideo, toggleLike, addComment, deleteComment } from '@/lib/actions'
import { notFound } from 'next/navigation'
import Player from './Player'
import { money } from '@/lib/money'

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

  // Likes and comments are readable by everyone (no login, no purchase).
  const [{ count: likes }] = await q('select count(*)::int as count from likes where video_id=$1', [id])
  const liked = me ? (await q('select 1 from likes where video_id=$1 and user_id=$2', [id, me.id])).length > 0 : false
  const comments = await q('select c.id,c.body,c.created_at,c.user_id,u.full_name from comments c join users u on u.id=c.user_id where c.video_id=$1 order by c.created_at desc limit 100', [id])

  return (<>
    <div className="card">
      <h2>{v.title}</h2><small>by {v.creator_name} · {money(v.price)}</small>
      {owned && v.video_file ? <Player src={`/api/file/${id}/full`} />
        : v.preview_file ? <><small>Free preview. Buy to watch the full video.</small><Player src={`/api/file/${id}/preview`} /></>
        : <p><small>No preview available.</small></p>}
      <p>{v.description}</p>
      {owned && v.allow_download && <a href={`/api/file/${id}/download`}>⬇ Download (purchased)</a>}
      {error && <p className="err">{error}</p>}
      {!owned && (me?.role === 'viewer' ? (
        <form action={buyVideo}>
          <input type="hidden" name="video_id" value={id} />
          <select name="provider"><option value="orange_money">Orange Money</option><option value="afrimoney">Afrimoney</option></select>
          <input name="phone" placeholder="Mobile money number" required />
          <button>Buy for {money(v.price)}</button>
        </form>) : !me ? <p><a href="/login">Log in</a> as a viewer to buy.</p> : null)}
      <form action={toggleLike} style={{ marginTop: 10 }}>
        <input type="hidden" name="video_id" value={id} />
        {me ? <button className="s">{liked ? '❤️ Liked' : '🤍 Like'} · {likes}</button> : <small>❤️ {likes} likes · <a href="/login">log in</a> to like</small>}
      </form>
    </div>

    <div className="card">
      <h3>Comments ({comments.length})</h3>
      {me ? (
        <form action={addComment}>
          <input type="hidden" name="video_id" value={id} />
          <input name="body" maxLength={1000} placeholder="Write a comment…" required />
          <button>Post</button>
        </form>) : <p><small><a href="/login">Log in</a> to comment. Anyone can read.</small></p>}
      {comments.map(c => (
        <div key={c.id} className="cm">
          <b>{c.full_name}</b> <small>{new Date(c.created_at).toLocaleString()}</small>
          <div>{c.body}</div>
          {me && (me.id === c.user_id || me.role === 'admin') && (
            <form action={deleteComment} className="inline">
              <input type="hidden" name="id" value={c.id} /><input type="hidden" name="video_id" value={id} />
              <button className="s">Delete</button>
            </form>)}
        </div>))}
      {!comments.length && <small>No comments yet.</small>}
    </div>
  </>)
}

