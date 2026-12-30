import Link from 'next/link'
import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { buyVideo, saveVideoToLibrary, toggleLike, addComment, deleteComment } from '@/lib/actions'
import { createPlaybackToken } from '@/lib/playback'
import { notFound } from 'next/navigation'
import Player from './Player'
import { money } from '@/lib/money'

const fmtDur = (s: number) => s > 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ''

export default async function VideoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params
  const { error } = await searchParams
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const me = await currentUser()
  const [v] = await q(
    `select v.*, u.full_name as creator_name, u.username as creator_username, u.photo_file as creator_photo, c.name as category_name
     from videos v join users u on u.id=v.creator_id left join categories c on c.id=v.category_id where v.id=$1`,
    [id]
  )
  const privileged = !!me && !!v && (me.role === 'admin' || me.id === v.creator_id)
  if (!v || (v.status !== 'published' && !privileged)) notFound()

  let owned = privileged
  if (me && !owned) owned = (await q('select 1 from purchases where video_id=$1 and buyer_id=$2', [id, me.id])).length > 0
  if (me && v.status === 'published') await q('insert into video_views(video_id,viewer_id) values ($1,$2)', [id, me.id])

  const [prog] = me && owned ? await q('select seconds from watch_progress where user_id=$1 and video_id=$2', [me.id, id]) : []

  // Purchaser-only likes & comments: unpaid viewers cannot read, like, or comment.
  const [{ count: likes }] = await q('select count(*)::int as count from likes where video_id=$1', [id])
  const liked = me && owned ? (await q('select 1 from likes where video_id=$1 and user_id=$2', [id, me.id])).length > 0 : false
  const comments = owned
    ? await q(
        `select c.id, c.body, c.parent_id, c.created_at, c.user_id, u.full_name, u.username, u.role
         from comments c join users u on u.id=c.user_id
         where c.video_id=$1 order by c.created_at asc limit 200`,
        [id]
      )
    : []
  const topComments = comments.filter(c => !c.parent_id).reverse()
  const repliesByParent = new Map<string, typeof comments>()
  for (const c of comments) {
    if (c.parent_id) {
      const list = repliesByParent.get(c.parent_id) ?? []
      list.push(c)
      repliesByParent.set(c.parent_id, list)
    }
  }

  const previewSeconds = v.content_type === 'content_creator' ? 3 : 10
  const fullToken = owned && me ? createPlaybackToken(id, me.id, 'full') : null
  const previewToken = !owned ? createPlaybackToken(id, me?.id ?? 'guest', 'preview') : null

  return (<div>
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
        <div>
          <h2 style={{ margin: '0 0 4px' }}>{v.title}</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {v.creator_photo && <img src={`/api/avatar/${v.creator_id}`} alt="" className="avatar" style={{ width: 28, height: 28 }} />}
            <small>
              <Link href={`/creator/${v.creator_id}`}><b>{v.creator_username ? `@${v.creator_username}` : v.creator_name}</b></Link>
              {v.category_name && ` · ${v.category_name}`}
              {v.duration_seconds > 0 && ` · ⏱ ${fmtDur(v.duration_seconds)}`}
              {` · 👁 ${v.views} views · `}
              <b>{money(v.price)}</b>
            </small>
          </div>
        </div>
        {owned && <span style={{ fontSize: 12, padding: '4px 10px', borderRadius: 99, background: 'rgba(107,255,176,.15)', color: '#6bffb0' }}>✓ Unlocked · Streaming only</span>}
      </div>

      {owned && v.video_file && fullToken ? (
        <Player
          src={`/api/file/${id}/full?token=${encodeURIComponent(fullToken)}`}
          videoId={id}
          startSeconds={prog?.seconds ?? 0}
          watermark={me?.username ? `@${me.username}` : me?.email}
        />
      ) : (v.preview_file || v.video_file) && previewToken ? (
        <Player
          src={`/api/file/${id}/preview?token=${encodeURIComponent(previewToken)}`}
          videoId={id}
          previewLimitSeconds={previewSeconds}
          priceLabel={money(v.price)}
        />
      ) : (
        <p><small>No preview available.</small></p>
      )}

      <p>{v.description}</p>
      {owned && me?.role === 'viewer' && (
        <form action={saveVideoToLibrary} style={{ margin: '8px 0 12px' }}>
          <input type="hidden" name="video_id" value={id} />
          <button type="submit" className="s">📚 Save to My Library</button>
          <small style={{ display: 'block', marginTop: 6 }}>Streaming only. This is not available for offline playback.</small>
        </form>
      )}
      {error && <p className="err">{error}</p>}

      {!owned && (me?.role === 'viewer' ? (
        <form action={buyVideo} className="pay-sheet">
          <b>Pay {money(v.price)} to watch the full video</b>
          <small style={{ display: 'block', marginBottom: 8 }}>Pay once to unlock full online streaming, likes, and purchaser-only comments.</small>
          <input type="hidden" name="video_id" value={id} />
          <select name="provider" defaultValue="monime">
            <option value="monime">Reel Market Pay (Recommended · SLE)</option>
            <option value="orange_money">Orange Money</option>
            <option value="afrimoney">Afrimoney</option>
          </select>
          <input name="phone" placeholder="Mobile number (e.g. +23276...)" required />
          <button style={{ width: '100%' }}>Pay {money(v.price)} &amp; Unlock Video</button>
        </form>
      ) : !me ? (
        <p><Link href="/login">Log in</Link> as a viewer to pay and watch this video online.</p>
      ) : null)}

      {owned ? (
        <form action={toggleLike} style={{ marginTop: 10 }}>
          <input type="hidden" name="video_id" value={id} />
          <button className="s">{liked ? '❤️ Liked' : '🤍 Like'} · {likes}</button>
        </form>
      ) : (
        <p style={{ marginTop: 10 }}><small>🔒 ❤️ {likes} likes · Pay to unlock full online video and like.</small></p>
      )}
    </div>

    <div className="card">
      <h3>Comments {owned ? `(${comments.length})` : '(Purchasers Only)'}</h3>
      {!owned ? (
        <p><small>🔒 Only verified purchasers can read and post comments. Unlock this video above to join the conversation.</small></p>
      ) : (<div>
        <form action={addComment} style={{ marginBottom: 14 }}>
          <input type="hidden" name="video_id" value={id} />
          <input name="body" maxLength={1000} placeholder="Write a comment..." required />
          <button>Post comment</button>
        </form>
        {topComments.map(c => (
          <div key={c.id} className="cm">
            <b>{c.username ? `@${c.username}` : c.full_name}</b>
            {c.user_id === v.creator_id && <span className="badge-creator">Creator</span>}{' '}
            <small style={{ display: 'inline' }}>{new Date(c.created_at).toLocaleString()}</small>
            <div style={{ margin: '4px 0' }}>{c.body}</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {me && (me.id === c.user_id || me.role === 'admin') && (
                <form action={deleteComment} className="inline">
                  <input type="hidden" name="id" value={c.id} /><input type="hidden" name="video_id" value={id} />
                  <button className="s" style={{ padding: '4px 9px', fontSize: 12 }}>Delete</button>
                </form>
              )}
            </div>
            {(repliesByParent.get(c.id) ?? []).map(r => (
              <div key={r.id} className="cm-reply">
                <b>{r.username ? `@${r.username}` : r.full_name}</b>
                {r.user_id === v.creator_id && <span className="badge-creator">Creator</span>}{' '}
                <small style={{ display: 'inline' }}>{new Date(r.created_at).toLocaleString()}</small>
                <div>{r.body}</div>
              </div>
            ))}
            {me && (me.id === v.creator_id || me.role === 'admin') && (
              <form action={addComment} style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <input type="hidden" name="video_id" value={id} />
                <input type="hidden" name="parent_id" value={c.id} />
                <input name="body" maxLength={1000} placeholder="Reply as creator..." style={{ margin: 0, flex: 1, padding: '6px 9px', fontSize: 13 }} required />
                <button className="s" style={{ padding: '6px 10px', fontSize: 12 }}>Reply</button>
              </form>
            )}
          </div>
        ))}
        {!topComments.length && <small>No comments yet. Be the first verified purchaser to comment!</small>}
      </div>)}
    </div>
  </div>)
}
