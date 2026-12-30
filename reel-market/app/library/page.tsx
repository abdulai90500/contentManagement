import Link from 'next/link'
import { redirect } from 'next/navigation'
import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { money } from '@/lib/money'
import { removeVideoFromLibrary } from '@/lib/actions'

export default async function Library() {
  const me = await currentUser()
  if (!me) redirect('/login')
  if (me.role !== 'viewer') redirect(me.role === 'admin' ? '/admin' : '/verify')
  const videos = await q(
    `select v.id, v.title, v.thumbnail_file, p.created_at as purchased_at,
            coalesce(wp.seconds, 0) as watched_sec, coalesce(nullif(wp.duration, 0), v.duration_seconds, 0) as total_sec
     from purchases p
     join videos v on v.id=p.video_id
     left join watch_progress wp on wp.video_id=v.id and wp.user_id=$1
     where p.buyer_id=$1 and p.saved_to_library=true
     order by p.created_at desc`,
    [me.id]
  )
  const txs = await q('select * from transactions where buyer_id=$1 order by created_at desc', [me.id])
  return (<div>
    <h2>📚 My Library ({videos.length})</h2>
    <small style={{ display: 'block', marginBottom: 14 }}>Your saved videos stay linked to your account across all devices. Streaming only — no offline access.</small>
    <div className="grid">
      {videos.map(v => {
        const pct = v.total_sec > 0 ? Math.min(100, Math.round((v.watched_sec / v.total_sec) * 100)) : 0
        return (
          <div key={v.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Link href={`/video/${v.id}`}>
            {v.thumbnail_file ? <img className="th" src={`/api/file/${v.id}/thumb`} alt="" /> : <div className="th" />}
            <b>{v.title}</b>
          </Link>
            <small>Unlocked {new Date(v.purchased_at).toLocaleDateString()}</small>
            <div className="prog-track"><div className="prog-fill" style={{ width: `${pct}%` }} /></div>
            <small>{pct > 0 ? `${pct}% watched · Resume` : 'Watch online'}</small>
            <Link href={`/video/${v.id}`}><button type="button" className="s">▶ Watch Online</button></Link>
            <form action={removeVideoFromLibrary}>
              <input type="hidden" name="video_id" value={v.id} />
              <button type="submit" className="s">Remove from Library</button>
            </form>
          </div>
        )
      })}
    </div>
    {!videos.length && <p>No purchases yet. <Link href="/">Browse videos</Link>.</p>}
    <h3>Payment history</h3>
    <div className="card"><table><tbody><tr><th>Date</th><th>Reference</th><th>Amount</th><th>Provider</th><th>Status</th></tr>
      {txs.map(t => <tr key={t.id}><td>{new Date(t.created_at).toLocaleString()}</td><td>{t.reference}</td><td>{money(t.amount)}</td><td>{t.provider}</td><td>{t.status}</td></tr>)}
    </tbody></table></div>
  </div>)
}
