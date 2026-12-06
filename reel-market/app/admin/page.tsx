import Link from 'next/link'
import { q, commissionRate, pct } from '@/lib/db'
import { requireRole } from '@/lib/auth'
import { setVideoStatus, setUserStatus, refund, processWithdrawal, adminResetLink } from '@/lib/actions'
import { money as $ } from '@/lib/money'

const sum = (a: any[], k: string) => a.reduce((x, r) => x + Number(r[k]), 0)

export default async function Admin({ searchParams }: { searchParams: Promise<{ added?: string; reset_link?: string }> }) {
  await requireRole('admin')
  const { added, reset_link } = await searchParams
  const rate = pct(await commissionRate())
  const [users, videos, txs, coms, wds, logs] = await Promise.all([
    q('select id,full_name,username,email,role,status,creator_type,nin,channel_url,photo_file from users order by created_at desc'),
    q('select id,title,status,price,creator_id from videos order by created_at desc'),
    q('select * from transactions order by created_at desc limit 100'),
    q('select amount from commissions'),
    q('select * from withdrawals order by created_at desc'),
    q('select * from audit_logs order by created_at desc limit 50'),
  ])
  const name = (id: string) => users.find(u => u.id === id)?.full_name ?? id?.slice(0, 6)
  const ok = txs.filter(t => t.status === 'success')
  const gross = sum(ok, 'amount'), fee = sum(coms, 'amount')
  const day = (d: number) => sum(ok.filter(t => Date.now() - +new Date(t.created_at) < d * 864e5), 'amount')
  const pending = videos.filter(v => v.status === 'pending')
  return (<>
    {added && <p style={{ color: '#6bffb0' }}>User created.</p>}
    {reset_link && <div className="card"><b>One-time password reset link (valid 1 hour). Send it to the user:</b><br /><input readOnly value={reset_link} /></div>}
    <div className="stats">
      <div className="stat">Users<b>{users.length}</b></div>
      <div className="stat">Creators / Viewers<b>{users.filter(u => u.role === 'creator').length} / {users.filter(u => u.role === 'viewer').length}</b></div>
      <div className="stat">Videos<b>{videos.length}</b></div>
      <div className="stat">Awaiting approval<b>{pending.length}</b></div>
      <div className="stat">Successful sales<b>{ok.length}</b></div>
      <div className="stat">Gross sales<b>{$(gross)}</b></div>
      <div className="stat">Creator earnings<b>{$(gross - fee)}</b></div>
      <div className="stat">Admin commission (current {rate})<b>{$(fee)}</b></div>
      <div className="stat">Pending withdrawals<b>{wds.filter(w => w.status === 'requested').length}</b></div>
      <div className="stat">Failed / refunded<b>{txs.filter(t => t.status === 'failed').length} / {txs.filter(t => t.status === 'refunded').length}</b></div>
      <div className="stat">Sales 1d / 7d / 30d<b style={{ fontSize: 14 }}>{$(day(1))} / {$(day(7))} / {$(day(30))}</b></div>
    </div>

    <h3>Videos (approve before they go public)</h3>
    <div className="card"><table><tbody><tr><th>Title</th><th>Creator</th><th>Price</th><th>Status</th><th></th></tr>
      {videos.map(v => <tr key={v.id}><td><Link href={`/video/${v.id}`}>{v.title}</Link></td><td>{name(v.creator_id)}</td><td>{$(v.price)}</td><td>{v.status}</td><td>
        {['published', 'rejected'].map(s => v.status !== s && <form key={s} action={setVideoStatus} className="inline"><input type="hidden" name="id" value={v.id} /><input type="hidden" name="status" value={s} /><button className="s">{s === 'published' ? 'Approve' : 'Reject/Unpublish'}</button> </form>)}
      </td></tr>)}
    </tbody></table></div>

    <h3>Withdrawal requests</h3>
    <div className="card"><table><tbody><tr><th>Creator</th><th>Amount</th><th>Method</th><th>Account</th><th>Status</th><th></th></tr>
      {wds.map(w => <tr key={w.id}><td>{name(w.creator_id)}</td><td>{$(w.amount)}</td><td>{w.method}</td><td>{w.account}</td><td>{w.status}</td><td>
        {w.status === 'requested' && <form action={processWithdrawal} className="inline"><input type="hidden" name="id" value={w.id} />
          <input name="reference" placeholder="Payout ref" style={{ width: 120 }} />
          <button name="approve" value="1">Mark paid</button> <button name="approve" value="0" className="s">Reject</button></form>}
      </td></tr>)}
    </tbody></table></div>

    <h3>Transactions</h3>
    <div className="card"><table><tbody><tr><th>Date</th><th>Ref</th><th>Buyer</th><th>Creator</th><th>Amount</th><th>Status</th><th></th></tr>
      {txs.map(t => <tr key={t.id}><td>{new Date(t.created_at).toLocaleDateString()}</td><td>{t.reference.slice(0, 12)}...</td><td>{name(t.buyer_id)}</td><td>{name(t.creator_id)}</td><td>{$(t.amount)}</td><td>{t.status}</td><td>
        {t.status === 'success' && <form action={refund} className="inline"><input type="hidden" name="id" value={t.id} /><button className="s">Refund</button></form>}</td></tr>)}
    </tbody></table></div>

    <h3>Users <Link href="/admin/add-user" style={{ fontSize: 14 }}>+ Add user</Link></h3>
    <div className="card"><table><tbody><tr><th>User</th><th>Email</th><th>Role / type</th><th>NIN</th><th>Status</th><th></th></tr>
      {users.map(u => <tr key={u.id}><td><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{u.photo_file && <img src={`/api/avatar/${u.id}`} alt="" className="avatar" />}<div>{u.full_name}{u.username && <><br /><small>@{u.username}</small></>}</div></div></td><td>{u.email}</td>
        <td>{u.role}{u.creator_type ? ' / ' + u.creator_type : ''}{u.channel_url && <> · <a href={u.channel_url} target="_blank" rel="noreferrer">channel</a></>}</td>
        <td>{u.nin ?? '-'}</td><td>{u.status}</td><td>
        <form action={adminResetLink} className="inline"><input type="hidden" name="id" value={u.id} /><button className="s">Reset password</button></form>{' '}
        {u.role !== 'admin' && <form action={setUserStatus} className="inline"><input type="hidden" name="id" value={u.id} /><input type="hidden" name="status" value={u.status === 'active' ? 'suspended' : 'active'} /><button className="s">{u.status === 'active' ? 'Suspend' : 'Activate'}</button></form>}</td></tr>)}
    </tbody></table></div>

    <h3>Audit log</h3>
    <div className="card"><table><tbody>{logs.map(l => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString()}</td><td>{l.action}</td><td>{l.target}</td></tr>)}</tbody></table></div>
  </>)
}
