import Link from 'next/link'
import { q } from '@/lib/db'
import { requireVerifiedCreator } from '@/lib/auth'
import { deleteVideo } from '@/lib/actions'
import { money as $ } from '@/lib/money'

export default async function MyVideos({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const me = await requireVerifiedCreator()
  const { q: term = '', status = '' } = await searchParams
  const params: unknown[] = [me.id, `%${term.trim()}%`]
  let where = 'v.creator_id=$1 and v.title ilike $2'
  if (['published', 'pending', 'draft', 'rejected'].includes(status)) {
    params.push(status)
    where += ` and v.status=$${params.length}`
  }
  const videos = await q(`
    select v.*,
      (select count(*)::int from likes l where l.video_id=v.id) as likes,
      (select count(*)::int from comments c where c.video_id=v.id) as comments,
      (select count(*)::int from purchases p where p.video_id=v.id) as sales
    from videos v
    where ${where}
    order by v.created_at desc`, params)

  return (<div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
      <h2 style={{ margin: 0 }}>My videos ({videos.length})</h2>
      <Link href="/upload"><button>+ Upload video</button></Link>
    </div>

    <form className="card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <input name="q" defaultValue={term} placeholder="🔍 Search your videos..." style={{ flex: 3, minWidth: 200, margin: 0 }} />
      <select name="status" defaultValue={status} style={{ flex: 1, minWidth: 140, margin: 0 }}>
        <option value="">All statuses</option>
        <option value="published">Published</option>
        <option value="pending">Pending approval</option>
        <option value="draft">Draft</option>
        <option value="rejected">Rejected</option>
      </select>
      <button>Filter</button>
    </form>

    <div className="grid">
      {videos.map(v => (
        <div key={v.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Link href={`/video/${v.id}`}>
            {v.thumbnail_file ? <img className="th" src={`/api/file/${v.id}/thumb`} alt="" /> : <div className="th" />}
          </Link>
          <Link href={`/video/${v.id}`}><b>{v.title}</b></Link>
          <small>Status: <b>{v.status}</b> · {$(v.price)}</small>
          <small>👁 {v.views} views · ❤️ {v.likes} · 💬 {v.comments} · 🛒 {v.sales} sales</small>
          <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 6 }}>
            <Link href={`/video/${v.id}`}><button className="s" type="button">Watch</button></Link>
            <form action={deleteVideo} className="inline">
              <input type="hidden" name="id" value={v.id} />
              <button className="s" style={{ background: '#8b2a2a' }}>Delete</button>
            </form>
          </div>
        </div>
      ))}
    </div>
    {!videos.length && <p>You have not uploaded any videos yet. <Link href="/upload">Upload your first video</Link>.</p>}
  </div>)
}
