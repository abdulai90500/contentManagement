import Link from 'next/link'
import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { money } from '@/lib/money'
import SplitLogin from './login/SplitLogin'

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; sort?: string; max?: string; error?: string; msg?: string }> }) {
  const { q: term = '', cat = '', sort = 'new', max = '', error, msg } = await searchParams
  const me = await currentUser()
  if (!me) return <SplitLogin error={error} msg={msg} />

  const cats = await q('select * from categories order by name')
  const params: unknown[] = []
  const where = ["v.status='published'", "u.status='active'"]
  if (term.trim()) {
    params.push(`%${term.trim()}%`, term.trim().toLowerCase().replace(/\s+/g, ''))
    where.push(`(v.title ilike $1 or v.description ilike $1 or u.full_name ilike $1 or c.name ilike $1 or $2 = any(v.tags))`)
  }
  if (cat) { params.push(Number(cat)); where.push(`v.category_id=$${params.length}`) }
  if (max) { params.push(Number(max)); where.push(`v.price<=$${params.length}`) }
  const order = sort === 'popular' ? 'v.views desc' : sort === 'price' ? 'v.price asc' : 'v.created_at desc'
  const videos = await q(`select v.id,v.title,v.price,v.views,v.thumbnail_file,u.full_name as creator_name
    from videos v join users u on u.id=v.creator_id left join categories c on c.id=v.category_id
    where ${where.join(' and ')} order by ${order} limit 60`, params)
  return (<>
    <form className="card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <input name="q" defaultValue={term} placeholder="🔍 Search title, creator, category or tags..." style={{ flex: 3, minWidth: 220 }} />
      <select name="cat" defaultValue={cat} style={{ flex: 1 }}><option value="">All categories</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <input name="max" type="number" defaultValue={max} placeholder="Max price (Le)" style={{ flex: 1 }} />
      <select name="sort" defaultValue={sort} style={{ flex: 1 }}><option value="new">Newest</option><option value="popular">Most popular</option><option value="price">Lowest price</option></select>
      <button>Search</button>
    </form>
    <div className="grid">
      {videos.map(v => (
        <Link key={v.id} href={`/video/${v.id}`} className="card">
          {v.thumbnail_file ? <img className="th" src={`/api/file/${v.id}/thumb`} alt="" /> : <div className="th" />}
          <b>{v.title}</b><br /><small>by {v.creator_name} · {v.views} views</small><br /><b>{money(v.price)}</b>
        </Link>
      ))}
    </div>
    {!videos.length && <p>No videos found.</p>}
  </>)
}
