import Link from 'next/link'
import { supabase, requireRole } from '@/lib/supabase'

export default async function Library() {
  const me = await requireRole('viewer')
  const sb = await supabase()
  const { data: purchases } = await sb.from('purchases').select('video_id, created_at').eq('buyer_id', me.id)
  const ids = purchases?.map(p => p.video_id) ?? []
  const { data: videos } = ids.length ? await sb.from('videos').select('id,title,thumbnail_url').in('id', ids) : { data: [] }
  const { data: txs } = await sb.from('transactions').select('*').eq('buyer_id', me.id).order('created_at', { ascending: false })
  return (<>
    <h2>My library</h2>
    <div className="grid">{videos?.map(v => <Link key={v.id} href={`/video/${v.id}`} className="card">{v.thumbnail_url && <img className="th" src={v.thumbnail_url} alt="" />}<b>{v.title}</b></Link>)}</div>
    {!videos?.length && <p>No purchases yet.</p>}
    <h3>Payment history</h3>
    <div className="card"><table><tbody><tr><th>Date</th><th>Reference</th><th>Amount</th><th>Provider</th><th>Status</th></tr>
      {txs?.map(t => <tr key={t.id}><td>{new Date(t.created_at).toLocaleString()}</td><td>{t.reference}</td><td>${t.amount}</td><td>{t.provider}</td><td>{t.status}</td></tr>)}
    </tbody></table></div>
  </>)
}
