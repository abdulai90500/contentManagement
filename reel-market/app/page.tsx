import Link from 'next/link'
import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { money } from '@/lib/money'
import { createPlaybackToken } from '@/lib/playback'
import SplitLogin from './login/SplitLogin'
import Player from './video/[id]/Player'

export default async function Home({ searchParams }: { searchParams: Promise<{ cat?: string; error?: string; msg?: string }> }) {
  const { cat = '', error, msg } = await searchParams
  const me = await currentUser()
  if (!me) return <SplitLogin error={error} msg={msg} />

  const cats = await q('select * from categories order by name')
  const params: unknown[] = [me.id]
  const where = ["v.status='published'", "u.status='active'"]
  if (cat) { params.push(Number(cat)); where.push(`v.category_id=$${params.length}`) }

  const videos = await q(
    `select v.id, v.title, v.description, v.price, v.views, v.duration_seconds, v.thumbnail_file, v.video_file, v.preview_file, v.creator_id,
      u.full_name as creator_name, u.username as creator_username, u.photo_file as creator_photo, c.name as category_name,
      (select count(*)::int from likes l where l.video_id=v.id) as likes,
      (select count(*)::int from comments cm where cm.video_id=v.id) as comments,
      (v.creator_id=$1 or exists(select 1 from purchases p where p.video_id=v.id and p.buyer_id=$1)) as unlocked
    from videos v
    join users u on u.id=v.creator_id
    left join categories c on c.id=v.category_id
    where ${where.join(' and ')}
    order by (v.views + (select count(*) from purchases p where p.video_id=v.id) * 10) desc, v.created_at desc
    limit 60`,
    params
  )

  return (
    <div className="feed-wrap">
      <div className="feed-pills">
        <Link href="/" className={!cat ? 'pill active' : 'pill'}>🔥 For You</Link>
        {cats.map(c => (
          <Link key={c.id} href={`/?cat=${c.id}`} className={cat === String(c.id) ? 'pill active' : 'pill'}>{c.name}</Link>
        ))}
      </div>

      <div className="tiktok-feed">
        {videos.map(v => {
          const unlocked = Boolean(v.unlocked) || me.role === 'admin'
          const token = unlocked
            ? createPlaybackToken(v.id, me.id, 'full')
            : createPlaybackToken(v.id, me.id, 'preview')
          const src = unlocked && v.video_file
            ? `/api/file/${v.id}/full?token=${encodeURIComponent(token)}`
            : (v.preview_file || v.video_file)
              ? `/api/file/${v.id}/preview?token=${encodeURIComponent(token)}`
              : null

          return (
            <article key={v.id} className="card tiktok-card">
              <div className="tiktok-stage">
                {src ? (
                  <Player
                    src={src}
                    videoId={v.id}
                    previewLimitSeconds={unlocked ? undefined : 10}
                    watermark={unlocked ? (me.username ? `@${me.username}` : me.email) : undefined}
                    priceLabel={money(v.price)}
                  />
                ) : (
                  <div className="th">🎬</div>
                )}

                <div className="tiktok-rail">
                  <Link href={`/creator/${v.creator_id}`} className="rail-btn" title={v.creator_name}>
                    {v.creator_photo ? (
                      <img src={`/api/avatar/${v.creator_id}`} alt="" className="avatar" />
                    ) : (
                      <span className="rail-circle">👤</span>
                    )}
                  </Link>
                  <Link href={`/video/${v.id}`} className="rail-btn">
                    <span className="rail-circle">❤️</span>
                    <small>{v.likes}</small>
                  </Link>
                  <Link href={`/video/${v.id}`} className="rail-btn">
                    <span className="rail-circle">💬</span>
                    <small>{unlocked ? v.comments : '🔒'}</small>
                  </Link>
                  <Link href={`/video/${v.id}`} className="rail-btn">
                    <span className="rail-circle" style={{ background: unlocked ? 'rgba(48,209,88,.35)' : 'rgba(255,55,95,.85)' }}>
                      {unlocked ? '✓' : '🔓'}
                    </span>
                    <small>{unlocked ? 'Watch' : 'Unlock'}</small>
                  </Link>
                </div>
              </div>

              <div className="tiktok-meta">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Link href={`/creator/${v.creator_id}`} style={{ fontWeight: 700, color: '#fff' }}>
                    {v.creator_username ? `@${v.creator_username}` : v.creator_name}
                  </Link>
                  <Link href={`/video/${v.id}`} className="price-pill">
                    {unlocked ? '✓ Unlocked' : money(v.price)}
                  </Link>
                </div>
                <Link href={`/video/${v.id}`} style={{ color: '#f2f4f8', fontWeight: 600 }}>{v.title}</Link>
                {v.description && <small>{v.description}</small>}
                <small>{v.category_name ? `#${v.category_name} · ` : ''}👁 {v.views} views</small>
              </div>
            </article>
          )
        })}
        {!videos.length && (
          <div className="card" style={{ textAlign: 'center' }}>
            <p>No published videos in this category yet.</p>
            <Link href="/search"><button className="s">Browse all videos</button></Link>
          </div>
        )}
      </div>
    </div>
  )
}
