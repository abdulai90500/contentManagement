import Link from 'next/link'
import { q, commissionRate, pct } from '@/lib/db'
import { requireVerifiedCreator } from '@/lib/auth'
import { requestWithdrawal } from '@/lib/actions'
import { money as $ } from '@/lib/money'
import { BarChart, HorizontalBars } from '@/app/components/Charts'

function last14DaysEarnings(txs: any[]) {
  const days: { key: string; label: string; value: number }[] = []
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5)
    days.push({ key: d.toISOString().slice(0, 10), label: `${d.getMonth() + 1}/${d.getDate()}`, value: 0 })
  }
  const map = new Map(days.map(d => [d.key, d]))
  for (const t of txs) {
    const b = map.get(new Date(t.created_at).toISOString().slice(0, 10))
    if (b) b.value += Number(t.amount) - Number(t.fee ?? 0)
  }
  return days.map(({ label, value }) => ({ label, value }))
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string; q?: string; uploaded?: string }> }) {
  const me = await requireVerifiedCreator()
  const { error, q: term = '', uploaded } = await searchParams
  const like = `%${term.trim()}%`
  const rate = pct(await commissionRate())
  const [videos, txs, [bal], costs, wds, [tot]] = await Promise.all([
    q('select * from videos where creator_id=$1 and title ilike $2 order by created_at desc', [me.id, like]),
    q("select t.*, v.title, coalesce(c.amount,0) as fee from transactions t left join commissions c on c.transaction_id=t.id left join videos v on v.id=t.video_id where t.creator_id=$1 and t.status='success' and coalesce(v.title,'') ilike $2 order by t.created_at desc", [me.id, like]),
    q('select * from creator_balances where creator_id=$1', [me.id]),
    q('select vc.* from video_costs vc join videos v on v.id=vc.video_id where v.creator_id=$1', [me.id]),
    q('select * from withdrawals where creator_id=$1 order by created_at desc', [me.id]),
    q("select (select count(*)::int from videos where creator_id=$1) as videos, (select coalesce(sum(views),0)::int from videos where creator_id=$1) as views, (select count(*)::int from transactions where creator_id=$1 and status='success') as sales, (select coalesce(sum(amount),0) from transactions where creator_id=$1 and status='success') as gross, (select coalesce(sum(c.amount),0) from commissions c join transactions t on t.id=c.transaction_id where t.creator_id=$1) as fees", [me.id]),
  ])
  const net = Number(tot.gross) - Number(tot.fees)
  const cost = (id: string) => Number(costs.find(c => c.video_id === id)?.cost ?? 0)
  return (<div className="monime-dashboard">
    <div className="monime-dashboard-head">
      <div>
        <span className="monime-dashboard-eyebrow">OVERVIEW</span>
        <h1>Good day</h1>
      </div>
      <Link href="/upload" className="monime-action-link">Add balance</Link>
    </div>
    <div className="monime-balance-card">
      <div>
        <small>Available balance</small>
        <strong>{$(bal?.available)}</strong>
      </div>
      <div className="monime-balance-meta">
        <span><small>Pending</small><b>{$(bal?.pending_withdrawal)}</b></span>
        <span><small>Withdrawn</small><b>{$(bal?.withdrawn)}</b></span>
      </div>
    </div>
    {uploaded && <p style={{ color: '#6bffb0' }}>Video uploaded. It will go live after an admin approves it.</p>}
    <div className="stats">
      <div className="stat">Total videos uploaded<b>{tot.videos}</b></div>
      <div className="stat">Total views<b>{tot.views}</b></div>
      <div className="stat">Total sales<b>{tot.sales}</b></div>
      <div className="stat">Gross revenue<b>{$(tot.gross)}</b></div>
      <div className="stat">Your earnings ({pct(1 - (await commissionRate()))})<b>{$(net)}</b></div>
      <div className="stat">Platform fee ({rate})<b>{$(tot.fees)}</b></div>
      <div className="stat">Available balance<b>{$(bal?.available)}</b></div>
      <div className="stat">Pending withdrawals<b>{$(bal?.pending_withdrawal)}</b></div>
      <div className="stat">Total money withdrawn<b>{$(bal?.withdrawn)}</b></div>
    </div>

    <div className="charts-grid">
      <BarChart title="Daily Net Earnings (Last 14 Days)" data={last14DaysEarnings(txs)} valueLabel="Net earnings" color="#6bffb0" />
      <HorizontalBars
        title="Top Videos by Views"
        data={[...videos].sort((a, b) => b.views - a.views).slice(0, 5).map(v => ({ label: v.title, value: v.views, color: '#ff6b6b' }))}
      />
    </div>
    {error && <p className="err">{error}</p>}

    <form className="card" style={{ display: 'flex', gap: 8 }}>
      <input name="q" defaultValue={term} placeholder="🔍 Search your videos and sales…" style={{ flex: 1, margin: 0 }} />
      <button>Search</button>{term && <Link href="/dashboard" className="s" style={{ padding: 9 }}>Clear</Link>}
    </form>

    <h3>My videos <Link href="/upload" style={{ fontSize: 14 }}>+ Upload video</Link></h3>
    <div className="card"><table><tbody><tr><th>Title</th><th>Status</th><th>Price</th><th>Your cost</th><th>Views</th></tr>
      {videos.map(v => <tr key={v.id}><td><Link href={`/video/${v.id}`}>{v.title}</Link></td><td>{v.status}</td><td>{$(v.price)}</td><td>{$(cost(v.id))}</td><td>{v.views}</td></tr>)}
    </tbody></table>{!videos.length && <small>No videos found.</small>}</div>

    <h3>Sales &amp; earnings history</h3>
    <div className="card"><table><tbody><tr><th>Date</th><th>Video</th><th>Sale</th><th>Platform {rate}</th><th>You earn</th></tr>
      {txs.map(t => <tr key={t.id}><td>{new Date(t.created_at).toLocaleString()}</td><td>{t.title}</td><td>{$(t.amount)}</td><td>{$(t.fee)}</td><td>{$(Number(t.amount) - Number(t.fee))}</td></tr>)}
    </tbody></table>{!txs.length && <small>No sales found.</small>}</div>

    <h3>Withdrawals</h3>
    <form action={requestWithdrawal} className="card">
      <input name="amount" type="number" step="0.01" min="1" placeholder="Amount in Leones (≤ available balance)" required />
      <select name="method"><option value="orange_money">Orange Money</option><option value="afrimoney">Afrimoney</option><option value="bank">Bank transfer</option></select>
      <input name="account" placeholder="Phone number / bank account" required />
      <button>Request withdrawal</button>
    </form>
    <div className="card"><table><tbody><tr><th>Date</th><th>Amount</th><th>Method</th><th>Status</th><th>Reference</th></tr>
      {wds.map(w => <tr key={w.id}><td>{new Date(w.created_at).toLocaleDateString()}</td><td>{$(w.amount)}</td><td>{w.method}</td><td>{w.status}</td><td>{w.reference}</td></tr>)}
    </tbody></table></div>
  </div>)
}
