import Link from 'next/link'
import { q } from '@/lib/db'
import { requireRole } from '@/lib/auth'
import { money } from '@/lib/money'

export default async function Library() {
  const me = await requireRole('viewer')
  const videos = await q('select v.id,v.title,v.thumbnail_file from purchases p join videos v on v.id=p.video_id where p.buyer_id=$1 order by p.created_at desc', [me.id])
  const txs = await q('select * from transactions where buyer_id=$1 order by created_at desc', [me.id])
  return (<>
    <h2>My library</h2>
    <div className="grid">{videos.map(v => <Link key={v.id} href={`/video/${v.id}`} className="card">{v.thumbnail_file && <img className="th" src={`/api/file/${v.id}/thumb`} alt="" />}<b>{v.title}</b></Link>)}</div>
    {!videos.length && <p>No purchases yet.</p>}
    <h3>Payment history</h3>
    <div className="card"><table><tbody><tr><th>Date</th><th>Reference</th><th>Amount</th><th>Provider</th><th>Status</th></tr>
      {txs.map(t => <tr key={t.id}><td>{new Date(t.created_at).toLocaleString()}</td><td>{t.reference}</td><td>{money(t.amount)}</td><td>{t.provider}</td><td>{t.status}</td></tr>)}
    </tbody></table></div>
  </>)
}

