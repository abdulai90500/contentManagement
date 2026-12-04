import { q } from '@/lib/db'
import { requireRole } from '@/lib/auth'
import { createVideo, requestWithdrawal } from '@/lib/actions'

const $ = (n: number) => '$' + n.toFixed(2)

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireRole('creator')
  const { error } = await searchParams
  const [videos, txs, [bal], cats, costs, wds] = await Promise.all([
    q('select * from videos where creator_id=$1 order by created_at desc', [me.id]),
    q("select t.*, coalesce(c.amount,0) as fee from transactions t left join commissions c on c.transaction_id=t.id where t.creator_id=$1 and t.status='success' order by t.created_at desc", [me.id]),
    q('select * from creator_balances where creator_id=$1', [me.id]),
    q('select * from categories order by name'),
    q('select vc.* from video_costs vc join videos v on v.id=vc.video_id where v.creator_id=$1', [me.id]),
    q('select * from withdrawals where creator_id=$1 order by created_at desc', [me.id]),
  ])
  const gross = txs.reduce((a, t) => a + Number(t.amount), 0)
  const fees = txs.reduce((a, t) => a + Number(t.fee), 0)
  const net = gross - fees
  const views = videos.reduce((a, v) => a + v.views, 0)
  const cost = (id: string) => Number(costs.find(c => c.video_id === id)?.cost ?? 0)
  return (<>
    <div className="stats">
      <div className="stat">Videos<b>{videos.length}</b></div>
      <div className="stat">Views<b>{views}</b></div>
      <div className="stat">Sales<b>{txs.length}</b></div>
      <div className="stat">Gross revenue<b>{$(gross)}</b></div>
      <div className="stat">Net earnings (95%)<b>{$(net)}</b></div>
      <div className="stat">Commission (5%)<b>{$(fees)}</b></div>
      <div className="stat">Available balance<b>{$(Number(bal?.available ?? 0))}</b></div>
      <div className="stat">Pending withdrawals<b>{$(Number(bal?.pending_withdrawal ?? 0))}</b></div>
    </div>
    {error && <p className="err">{error}</p>}

    <form action={createVideo} className="card">
      <h3>Upload video</h3>
      <input name="title" placeholder="Video title" required />
      <textarea name="description" placeholder="Description" />
      <select name="category">{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <label>Video file</label><input name="video" type="file" accept="video/*" required />
      <label>Free preview clip (optional)</label><input name="preview" type="file" accept="video/*" />
      <label>Thumbnail</label><input name="thumbnail" type="file" accept="image/*" />
      <input name="price" type="number" step="0.01" min="0" placeholder="Selling price (USD)" required />
      <input name="cost" type="number" step="0.01" min="0" placeholder="Production cost (private, optional)" />
      <input name="tags" placeholder="Tags, comma separated" />
      <select name="visibility"><option value="pending">Submit for approval</option><option value="draft">Save as draft</option></select>
      <label><input type="checkbox" name="allow_download" style={{ width: 'auto' }} /> Allow buyers to download</label><br />
      <button>Upload</button>
    </form>

    <h3>My videos</h3>
    <div className="card"><table><tbody><tr><th>Title</th><th>Status</th><th>Price</th><th>Your cost</th><th>Views</th></tr>
      {videos.map(v => <tr key={v.id}><td>{v.title}</td><td>{v.status}</td><td>{$(Number(v.price))}</td><td>{$(cost(v.id))}</td><td>{v.views}</td></tr>)}
    </tbody></table></div>

    <h3>Sales &amp; earnings history</h3>
    <div className="card"><table><tbody><tr><th>Date</th><th>Reference</th><th>Sale</th><th>Platform 5%</th><th>You earn</th></tr>
      {txs.map(t => { const fee = Number(t.fee); return <tr key={t.id}><td>{new Date(t.created_at).toLocaleString()}</td><td>{t.reference}</td><td>{$(Number(t.amount))}</td><td>{$(fee)}</td><td>{$(Number(t.amount) - fee)}</td></tr> })}
    </tbody></table></div>

    <h3>Withdrawals</h3>
    <form action={requestWithdrawal} className="card">
      <input name="amount" type="number" step="0.01" min="1" placeholder="Amount (≤ available balance)" required />
      <select name="method"><option value="orange_money">Orange Money</option><option value="afrimoney">Afrimoney</option><option value="bank">Bank transfer</option></select>
      <input name="account" placeholder="Phone number / bank account" required />
      <button>Request withdrawal</button>
    </form>
    <div className="card"><table><tbody><tr><th>Date</th><th>Amount</th><th>Method</th><th>Status</th><th>Reference</th></tr>
      {wds.map(w => <tr key={w.id}><td>{new Date(w.created_at).toLocaleDateString()}</td><td>{$(Number(w.amount))}</td><td>{w.method}</td><td>{w.status}</td><td>{w.reference}</td></tr>)}
    </tbody></table></div>
  </>)
}

