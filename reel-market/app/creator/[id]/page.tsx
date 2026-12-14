import Link from 'next/link'
import { notFound } from 'next/navigation'
import { q } from '@/lib/db'
import { money } from '@/lib/money'

const fmtDur = (s: number) => s > 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ''

export default async function CreatorProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const [creator] = await q(
    "select id, full_name, username, creator_type, photo_file, created_at from users where id=$1 and status='active'",
    [id]
  )
  if (!creator) notFound()
  const videos = await q(
    "select id, title, description, price, views, duration_seconds, thumbnail_file from videos where creator_id=$1 and status='published' order by created_at desc",
    [id]
  )
  const totalViews = videos.reduce((a, v) => a + Number(v.views || 0), 0)

  return (<div>
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
      {creator.photo_file ? (
        <img src={`/api/avatar/${creator.id}`} alt="" className="avatar" style={{ width: 68, height: 68 }} />
      ) : (
        <div className="avatar" style={{ width: 68, height: 68, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>🎬</div>
      )}
      <div>
        <h2 style={{ margin: '0 0 4px' }}>{creator.full_name}</h2>
        <small>
          {creator.username ? `@${creator.username} · ` : ''}
          {creator.creator_type ? creator.creator_type.replace('_', ' ') + ' · ' : ''}
          {videos.length} videos · {totalViews} views
        </small>
      </div>
    </div>

    <h3>Published videos</h3>
    <div className="grid">
      {videos.map(v => (
        <Link key={v.id} href={`/video/${v.id}`} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ position: 'relative' }}>
            {v.thumbnail_file ? <img className="th" src={`/api/file/${v.id}/thumb`} alt="" /> : <div className="th" />}
            {v.duration_seconds > 0 && <span className="dur-badge">{fmtDur(v.duration_seconds)}</span>}
          </div>
          <b>{v.title}</b>
          <small>👁 {v.views} views</small>
          <b>{money(v.price)}</b>
        </Link>
      ))}
    </div>
    {!videos.length && <p><small>No published videos yet.</small></p>}
  </div>)
}
