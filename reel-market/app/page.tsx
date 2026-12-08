import Link from 'next/link'
import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { money } from '@/lib/money'
import SplitLogin from './login/SplitLogin'

const fmtDur = (s: number) => s > 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ''

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; sort?: string; max?: string; error?: string; msg?: string }> }) {
  const { q: term = '', cat = '', sort = 'trending', max = '', error, msg } = await searchParams
  const me = await currentUser()
  if (!me) return <SplitLogin error={error} msg={msg} />

  const cats = await q('select * from categories order by name')
  const params: unknown[] = []
  const where = ["v.status='published'", "u.status='active'"]
  if (term.trim()) {
    params.push(`%${term.trim()}%`, term.trim().toLowerCase().replace(/\s+/g, ''))
    where.push(`(v.title ilike $1 or v.description ilike $1 or u.full_name ilike $1 or coalesce(u.username,'') ilike $1 or c.name ilike $1 or $2 = any(v.tags))`)
  }
  if (cat) { params.push(Number(cat)); where.push(`v.category_id=$${params.length}`) }
  if (max) { params.push(Number(max)); where.push(`v.price<=$${params.length}`) }
  const order =
    sort === 'trending' ? '(v.views + (select count(*) from purchases p where p.video_id=v.id) * 10) desc, v.created_at desc'
    : sort === 'popular' ? 'v.views desc'
    : sort === 'price' ? 'v.price asc'
    : 'v.created_at desc'

  const videos = await q(`select v.id,v.title,v.description,v.price,v.views,v.duration_seconds,v.thumbnail_file,v.creator_id,
    u.full_name as creator_name,u.username as creator_username,u.photo_file as creator_photo,c.name as category_name
    from videos v join users u on u.id=v.creator_id left join categories c on c.id=v.category_id
    where ${where.join(' and ')} order by ${order} limit 60`, params)

  return (<>
    <form className="card search-box">
      <div className="search-row">
        <input name="q" defaultValue={term} placeholder="🔍 Search videos or creators..." />
        <button>Search</button>
      </div>
      <div className="search-filters">
        <select name="cat" defaultValue={cat}>
          <option value="">All categories</option>
          {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input name="max" type="number" defaultValue={max} placeholder="Max Le" />
        <select name="sort" defaultValue={sort}>
          <option value="trending">🔥 Trending</option>
          <option value="new">Newest</option>
          <option value="popular">Most viewed</option>
          <option value="price">Lowest price</option>
        </select>
      </div>
    </form>

    <div className="grid">
      {videos.map(v => (
        <div key={v.id} className="card vid-card">
          <Link href={`/video/${v.id}`} style={{ position: 'relative', display: 'block' }}>
            {v.thumbnail_file ? <img className="th" src={`/api/file/${v.id}/thumb`} alt="" /> : <div className="th">🎬</div>}
            {v.duration_seconds > 0 && <span className="dur-badge">{fmtDur(v.duration_seconds)}</span>}
          </Link>
          <Link href={`/video/${v.id}`} style={{ fontSize: 16, color: '#fff' }}><b>{v.title}</b></Link>
          {v.description && <small style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{v.description}</small>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 'auto' }}>
            {v.creator_photo && <img src={`/api/avatar/${v.creator_id}`} alt="" className="avatar" style={{ width: 26, height: 26 }} />}
            <small>
              <Link href={`/creator/${v.creator_id}`}>{v.creator_username ? `@${v.creator_username}` : v.creator_name}</Link>
              {v.category_name && ` · ${v.category_name}`}
            </small>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 2 }}>
            <span className="price-pill">{money(v.price)}</span>
            <small>👁 {v.views} · 10s preview</small>
          </div>
        </div>
      ))}
    </div>
    {!videos.length && <p style={{ textAlign: 'center' }}><small>No videos found.</small></p>}
  </>)
}
