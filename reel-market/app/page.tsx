import Link from 'next/link'
import { supabase } from '@/lib/supabase'

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; sort?: string; max?: string }> }) {
  const { q = '', cat = '', sort = 'new', max = '' } = await searchParams
  const sb = await supabase()
  const { data: cats } = await sb.from('categories').select('*')
  let query = sb.from('public_videos').select('*')
  const term = q.replace(/[,()%*]/g, ' ').trim()
  if (term) query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%,creator_name.ilike.%${term}%,tags.cs.{${term.toLowerCase().replace(/\s+/g, '')}}`)
  if (cat) query = query.eq('category_id', Number(cat))
  if (max) query = query.lte('price', Number(max))
  query = sort === 'popular' ? query.order('views', { ascending: false }) : sort === 'price' ? query.order('price') : query.order('created_at', { ascending: false })
  const { data: videos } = await query.limit(60)
  return (<>
    <form className="card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <input name="q" defaultValue={q} placeholder="Search title, creator, category or tags…" style={{ flex: 3, minWidth: 220 }} />
      <select name="cat" defaultValue={cat} style={{ flex: 1 }}><option value="">All categories</option>{cats?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <input name="max" type="number" defaultValue={max} placeholder="Max price" style={{ flex: 1 }} />
      <select name="sort" defaultValue={sort} style={{ flex: 1 }}><option value="new">Newest</option><option value="popular">Most popular</option><option value="price">Lowest price</option></select>
      <button>Search</button>
    </form>
    <div className="grid">
      {videos?.map(v => (
        <Link key={v.id} href={`/video/${v.id}`} className="card">
          {v.thumbnail_url ? <img className="th" src={v.thumbnail_url} alt="" /> : <div className="th" />}
          <b>{v.title}</b><br /><small>by {v.creator_name} · {v.views} views</small><br /><b>${Number(v.price).toFixed(2)}</b>
        </Link>
      ))}
    </div>
    {!videos?.length && <p>No videos found.</p>}
  </>)
}
