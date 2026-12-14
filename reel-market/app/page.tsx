import Link from 'next/link'
import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { money } from '@/lib/money'
import { createPlaybackToken } from '@/lib/playback'
import SplitLogin from './login/SplitLogin'
import Player from './video/[id]/Player'

const fmtDur = (s: number) => s > 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ''

const VIEWS = [
  { key: 'all', label: '🔥 All' },
  { key: 'content_creator', label: '📱 Content Creator' },
  { key: 'movies', label: '🎬 Movies' },
  { key: 'documentaries', label: '🎥 Documentaries' },
  { key: 'music_video', label: '🎵 Music Video' },
]

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; cat?: string; error?: string; msg?: string }>
}) {
  const { view: rawView = 'all', cat = '', error, msg } = await searchParams
  const me = await currentUser()
  if (!me) return <SplitLogin error={error} msg={msg} />

  const view = VIEWS.some(v => v.key === rawView) ? rawView : 'all'
  const cats = await q('select * from categories order by name')
  const params: unknown[] = [me.id]
  const where = ["v.status='published'", "u.status='active'"]
  if (view !== 'all') {
    params.push(view)
    where.push(`coalesce(v.content_type,'content_creator')=$${params.length}`)
  }
  if (cat) {
    params.push(Number(cat))
    where.push(`v.category_id=$${params.length}`)
  }

  const videos = await q(
    `select v.id, v.title, v.description, v.price, v.views, v.duration_seconds, v.content_type,
      v.thumbnail_file, v.video_file, v.preview_file, v.creator_id, v.created_at,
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

  const modeNav = (
    <div style={{ marginBottom: 14 }}>
      <div className="feed-pills">
        {VIEWS.map(v => (
          <Link key={v.key} href={v.key === 'all' ? '/' : `/?view=${v.key}`} className={view === v.key ? 'pill active' : 'pill'}>
            {v.label}
          </Link>
        ))}
      </div>
      <div className="feed-pills" style={{ marginBottom: 0 }}>
        <Link href={view === 'all' ? '/' : `/?view=${view}`} className={!cat ? 'pill sub-pill active' : 'pill sub-pill'}>
          All Categories
        </Link>
        {cats.map(c => (
          <Link
            key={c.id}
            href={`/?view=${view}&cat=${c.id}`}
            className={cat === String(c.id) ? 'pill sub-pill active' : 'pill sub-pill'}
          >
            {c.name}
          </Link>
        ))}
      </div>
    </div>
  )

  // 1. NETFLIX-STYLE LAYOUT for Movies & Documentaries
  if (view === 'movies' || view === 'documentaries') {
    const hero = videos[0]
    const label = view === 'movies' ? 'Movies' : 'Documentaries'
    const byCat = new Map<string, typeof videos>()
    for (const v of videos) {
      const k = v.category_name || 'Featured'
      const arr = byCat.get(k) ?? []
      arr.push(v)
      byCat.set(k, arr)
    }

    return (
      <div>
        {modeNav}
        {hero ? (
          <section className="nf-hero card">
            {hero.thumbnail_file && <img src={`/api/file/${hero.id}/thumb`} alt="" className="nf-hero-bg" />}
            <div className="nf-hero-scrim" />
            <div className="nf-hero-content">
              <span className="nf-tag">REEL MARKET {label.toUpperCase()}</span>
              <h1>{hero.title}</h1>
              {hero.description && <p>{hero.description}</p>}
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <Link href={`/video/${hero.id}`}>
                  <button>{hero.unlocked || me.role === 'admin' ? '▶ Watch & Download' : `▶ 10s Preview · Pay ${money(hero.price)}`}</button>
                </Link>
                <small>
                  by {hero.creator_username ? `@${hero.creator_username}` : hero.creator_name}
                  {hero.duration_seconds > 0 ? ` · ${fmtDur(hero.duration_seconds)}` : ''}
                </small>
              </div>
            </div>
          </section>
        ) : (
          <div className="card" style={{ textAlign: 'center' }}>
            <p>No {label.toLowerCase()} published yet.</p>
            <Link href="/"><button className="s">View all videos</button></Link>
          </div>
        )}

        {videos.length > 0 && (
          <section className="nf-section">
            <h3>🔥 Trending {label}</h3>
            <div className="nf-row">
              {videos.map(v => {
                const unlocked = Boolean(v.unlocked) || me.role === 'admin'
                return (
                  <Link key={v.id} href={`/video/${v.id}`} className="nf-poster">
                    {v.thumbnail_file ? <img src={`/api/file/${v.id}/thumb`} alt="" /> : <div className="nf-fallback">🎬</div>}
                    <div className="nf-poster-info">
                      <b>{v.title}</b>
                      <small>{unlocked ? '✓ Unlocked' : money(v.price)} · 10s preview</small>
                    </div>
                  </Link>
                )
              })}
            </div>
          </section>
        )}

        {[...byCat.entries()].map(([catName, items]) => (
          <section key={catName} className="nf-section">
            <h3>{catName}</h3>
            <div className="nf-row">
              {items.map(v => {
                const unlocked = Boolean(v.unlocked) || me.role === 'admin'
                return (
                  <Link key={v.id} href={`/video/${v.id}`} className="nf-poster">
                    {v.thumbnail_file ? <img src={`/api/file/${v.id}/thumb`} alt="" /> : <div className="nf-fallback">🎥</div>}
                    <div className="nf-poster-info">
                      <b>{v.title}</b>
                      <small>{unlocked ? '✓ Unlocked' : money(v.price)}</small>
                    </div>
                  </Link>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    )
  }

  // 2. YOUTUBE-STYLE LAYOUT for Music Videos
  if (view === 'music_video') {
    return (
      <div>
        {modeNav}
        <h3 style={{ margin: '0 0 12px' }}>🎵 Music Videos</h3>
        <div className="yt-grid">
          {videos.map(v => {
            const unlocked = Boolean(v.unlocked) || me.role === 'admin'
            return (
              <div key={v.id} className="card yt-card">
                <Link href={`/video/${v.id}`} style={{ position: 'relative', display: 'block' }}>
                  {v.thumbnail_file ? <img className="th" src={`/api/file/${v.id}/thumb`} alt="" /> : <div className="th">🎵</div>}
                  <span className="dur-badge">{v.duration_seconds > 0 ? fmtDur(v.duration_seconds) : '10s preview'}</span>
                </Link>
                <div className="yt-meta">
                  <Link href={`/creator/${v.creator_id}`}>
                    {v.creator_photo ? (
                      <img src={`/api/avatar/${v.creator_id}`} alt="" className="avatar" />
                    ) : (
                      <div className="avatar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>🎵</div>
                    )}
                  </Link>
                  <div className="yt-text">
                    <Link href={`/video/${v.id}`} style={{ color: '#fff', fontWeight: 600, fontSize: 15 }}>{v.title}</Link>
                    <small>
                      <Link href={`/creator/${v.creator_id}`}>{v.creator_username ? `@${v.creator_username}` : v.creator_name}</Link>
                    </small>
                    <small>👁 {v.views} views · ❤️ {v.likes} · {unlocked ? '✓ Paid & Downloadable' : money(v.price)}</small>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        {!videos.length && (
          <div className="card" style={{ textAlign: 'center' }}>
            <p>No music videos published yet.</p>
            <Link href="/"><button className="s">View all videos</button></Link>
          </div>
        )}
      </div>
    )
  }

  // 3. TIKTOK-STYLE VERTICAL FEED for Content Creator (3s preview) & All
  return (
    <div className="feed-wrap">
      {modeNav}
      <div className="tiktok-feed">
        {videos.map(v => {
          const unlocked = Boolean(v.unlocked) || me.role === 'admin'
          const previewLimit = v.content_type === 'content_creator' ? 3 : 10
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
                    previewLimitSeconds={unlocked ? undefined : previewLimit}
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
                    {unlocked ? '✓ Watch & Download' : `${money(v.price)} · ${previewLimit}s preview`}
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
            <p>No published videos in this section yet.</p>
            <Link href="/search"><button className="s">Browse all videos</button></Link>
          </div>
        )}
      </div>
    </div>
  )
}
