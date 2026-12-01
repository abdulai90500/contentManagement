import { supabase, requireRole } from '@/lib/supabase'
import { setVideoStatus, setUserStatus, refund, processWithdrawal } from '@/lib/actions'

const $ = (n: number) => '$' + n.toFixed(2)
const sum = (a: any[] | null, k: string) => (a ?? []).reduce((x, r) => x + Number(r[k]), 0)

export default async function Admin() {
  await requireRole('admin')
  const sb = await supabase()
  const [{ data: users }, { data: videos }, { data: txs }, { data: coms }, { data: wds }, { data: logs }] = await Promise.all([
    sb.from('profiles').select('*').order('created_at', { ascending: false }),
    sb.from('videos').select('id,title,status,price,creator_id').order('created_at', { ascending: false }),
    sb.from('transactions').select('*').order('created_at', { ascending: false }).limit(100),
    sb.from('commissions').select('amount'),
    sb.from('withdrawals').select('*').order('created_at', { ascending: false }),
    sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
  ])
  const name = (id: string) => users?.find(u => u.id === id)?.full_name ?? id.slice(0, 6)
  const ok = txs?.filter(t => t.status === 'success') ?? []
  const gross = sum(ok, 'amount'), fee = sum(coms, 'amount')
  const day = (d: number) => sum(ok.filter(t => Date.now() - +new Date(t.created_at) < d * 864e5), 'amount')
  return (<>
    <div className="stats">
      <div className="stat">Users<b>{users?.length}</b></div>
      <div className="stat">Creators / Viewers<b>{users?.filter(u => u.role === 'creator').length} / {users?.filter(u => u.role === 'viewer').length}</b></div>
      <div className="stat">Videos<b>{videos?.length}</b></div>
      <div className="stat">Successful sales<b>{ok.length}</b></div>
      <div className="stat">Gross sales<b>{$(gross)}</b></div>
      <div className="stat">Creator earnings<b>{$(gross - fee)}</b></div>
      <div className="stat">Admin commission (5%)<b>{$(fee)}</b></div>
      <div className="stat">Pending withdrawals<b>{wds?.filter(w => w.status === 'requested').length}</b></div>
      <div className="stat">Failed / refunded<b>{txs?.filter(t => t.status === 'failed').length} / {txs?.filter(t => t.status === 'refunded').length}</b></div>
      <div className="stat">Sales 1d / 7d / 30d<b style={{ fontSize: 15 }}>{$(day(1))} / {$(day(7))} / {$(day(30))}</b></div>
    </div>

    <h3>Videos awaiting approval &amp; all videos</h3>
    <div className="card"><table><tbody><tr><th>Title</th><th>Creator</th><th>Price</th><th>Status</th><th></th></tr>
      {videos?.map(v => <tr key={v.id}><td>{v.title}</td><td>{name(v.creator_id)}</td><td>{$(Number(v.price))}</td><td>{v.status}</td><td>
        {['published', 'rejected'].map(s => v.status !== s && <form key={s} action={setVideoStatus} className="inline"><input type="hidden" name="id" value={v.id} /><input type="hidden" name="status" value={s} /><button className="s">{s === 'published' ? 'Approve' : 'Reject/Unpublish'}</button> </form>)}
      </td></tr>)}
    </tbody></table></div>

    <h3>Withdrawal requests</h3>
    <div className="card"><table><tbody><tr><th>Creator</th><th>Amount</th><th>Method</th><th>Account</th><th>Status</th><th></th></tr>
      {wds?.map(w => <tr key={w.id}><td>{name(w.creator_id)}</td><td>{$(Number(w.amount))}</td><td>{w.method}</td><td>{w.account}</td><td>{w.status}</td><td>
        {w.status === 'requested' && <form action={processWithdrawal} className="inline"><input type="hidden" name="id" value={w.id} />
          <input name="reference" placeholder="Payout ref" style={{ width: 120 }} />
          <button name="approve" value="1">Mark paid</button> <button name="approve" value="0" className="s">Reject</button></form>}
      </td></tr>)}
    </tbody></table></div>

    <h3>Transactions</h3>
    <div className="card"><table><tbody><tr><th>Date</th><th>Ref</th><th>Buyer</th><th>Creator</th><th>Amount</th><th>Status</th><th></th></tr>
      {txs?.map(t => <tr key={t.id}><td>{new Date(t.created_at).toLocaleDateString()}</td><td>{t.reference.slice(0, 12)}…</td><td>{name(t.buyer_id)}</td><td>{name(t.creator_id)}</td><td>{$(Number(t.amount))}</td><td>{t.status}</td><td>
        {t.status === 'success' && <form action={refund} className="inline"><input type="hidden" name="id" value={t.id} /><button className="s">Refund</button></form>}</td></tr>)}
    </tbody></table></div>

    <h3>Users</h3>
    <div className="card"><table><tbody><tr><th>Name</th><th>Role</th><th>Status</th><th></th></tr>
      {users?.map(u => <tr key={u.id}><td>{u.full_name}</td><td>{u.role}</td><td>{u.status}</td><td>
        {u.role !== 'admin' && <form action={setUserStatus} className="inline"><input type="hidden" name="id" value={u.id} /><input type="hidden" name="status" value={u.status === 'active' ? 'suspended' : 'active'} /><button className="s">{u.status === 'active' ? 'Suspend' : 'Activate'}</button></form>}</td></tr>)}
    </tbody></table></div>

    <h3>Audit log</h3>
    <div className="card"><table><tbody>{logs?.map(l => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString()}</td><td>{l.action}</td><td>{l.target}</td></tr>)}</tbody></table></div>
  </>)
}
