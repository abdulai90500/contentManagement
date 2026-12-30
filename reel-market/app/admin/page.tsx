import Link from 'next/link'
import { q, commissionRate, pct } from '@/lib/db'
import { requireRole } from '@/lib/auth'
import { setVideoStatus, setUserStatus, setIdentityStatus, refund, processWithdrawal, adminResetLink, addCategory, deleteCategory, deleteComment, setCommissionRate } from '@/lib/actions'
import { money as $ } from '@/lib/money'
import { BarChart, HorizontalBars } from '@/app/components/Charts'

const sum = (a: any[], k: string) => a.reduce((x, r) => x + Number(r[k]), 0)

function last14Days(rows: any[], valKey: string, subKey?: string) {
  const days: { key: string; label: string; value: number; sub?: number }[] = []
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5)
    const key = d.toISOString().slice(0, 10)
    days.push({ key, label: `${d.getMonth() + 1}/${d.getDate()}`, value: 0, ...(subKey ? { sub: 0 } : {}) })
  }
  const map = new Map(days.map(d => [d.key, d]))
  for (const r of rows) {
    const bucket = map.get(new Date(r.created_at).toISOString().slice(0, 10))
    if (bucket) {
      bucket.value += Number(r[valKey] ?? 0)
      if (subKey) bucket.sub = (bucket.sub ?? 0) + Number(r[subKey] ?? 0)
    }
  }
  return days.map(({ label, value, sub }) => ({ label, value, ...(subKey ? { sub } : {}) }))
}

export default async function Admin({ searchParams }: { searchParams: Promise<{ added?: string; reset_link?: string }> }) {
  await requireRole('admin')
  const { added, reset_link } = await searchParams
  const rawRate = await commissionRate()
  const rate = pct(rawRate)
  const [users, videos, txs, coms, wds, logs, cats, comments] = await Promise.all([
    q('select id,full_name,username,email,role,status,creator_type,nin,channel_url,photo_file,identity_status,identity_document_type,identity_document_file,identity_selfie_file from users order by created_at desc'),
    q('select id,title,status,price,creator_id from videos order by created_at desc'),
    q('select t.*, coalesce(c.amount,0) as fee from transactions t left join commissions c on c.transaction_id=t.id order by t.created_at desc limit 100'),
    q('select amount from commissions'),
    q('select * from withdrawals order by created_at desc'),
    q('select * from audit_logs order by created_at desc limit 50'),
    q('select * from categories order by name'),
    q('select c.id, c.video_id, c.body, c.created_at, u.full_name, u.username, v.title as video_title from comments c join users u on u.id=c.user_id join videos v on v.id=c.video_id order by c.created_at desc limit 50'),
  ])
  const name = (id: string) => users.find(u => u.id === id)?.full_name ?? id?.slice(0, 6)
  const ok = txs.filter(t => t.status === 'success')
  const gross = sum(ok, 'amount'), fee = sum(coms, 'amount')
  const day = (d: number) => sum(ok.filter(t => Date.now() - +new Date(t.created_at) < d * 864e5), 'amount')
  const pending = videos.filter(v => v.status === 'pending')
  const pendingIdentity = users.filter(u => u.role === 'creator' && u.identity_status !== 'verified')
  return (<div>
    {added && <p style={{ color: '#6bffb0' }}>User created.</p>}
    {reset_link && <div className="card"><b>One-time password reset link (valid 1 hour). Send it to the user:</b><br /><input readOnly value={reset_link} /></div>}
    <div className="stats">
      <div className="stat">Users<b>{users.length}</b></div>
      <div className="stat">Creators / Viewers<b>{users.filter(u => u.role === 'creator').length} / {users.filter(u => u.role === 'viewer').length}</b></div>
      <div className="stat">Videos<b>{videos.length}</b></div>
      <div className="stat">Pending identity checks<b>{pendingIdentity.length}</b></div>
      <div className="stat">Awaiting approval<b>{pending.length}</b></div>
      <div className="stat">Successful sales<b>{ok.length}</b></div>
      <div className="stat">Gross sales<b>{$(gross)}</b></div>
      <div className="stat">Creator earnings<b>{$(gross - fee)}</b></div>
      <div className="stat">Admin commission (current {rate})<b>{$(fee)}</b></div>
      <div className="stat">Pending withdrawals<b>{wds.filter(w => w.status === 'requested').length}</b></div>
      <div className="stat">Failed / refunded<b>{txs.filter(t => t.status === 'failed').length} / {txs.filter(t => t.status === 'refunded').length}</b></div>
      <div className="stat">Sales 1d / 7d / 30d<b style={{ fontSize: 14 }}>{$(day(1))} / {$(day(7))} / {$(day(30))}</b></div>
    </div>

    <div className="charts-grid">
      <BarChart title={`Daily Sales & Admin ${rate} (Last 14 Days)`} data={last14Days(ok, 'amount', 'fee')} valueLabel="Gross sales" subLabel={`Admin ${rate}`} />
      <HorizontalBars
        title="Platform Overview"
        data={[
          { label: 'Published videos', value: videos.filter(v => v.status === 'published').length, color: '#6bffb0' },
          { label: 'Pending approval', value: pending.length, color: '#ffd166' },
          { label: 'Rejected / Draft', value: videos.filter(v => v.status === 'rejected' || v.status === 'draft').length, color: '#ff6b6b' },
          { label: 'Creators', value: users.filter(u => u.role === 'creator').length, color: '#5ea1ff' },
          { label: 'Viewers', value: users.filter(u => u.role === 'viewer').length, color: '#b388ff' },
        ]}
      />
    </div>

    <h3>Creator identity verification (required before first upload)</h3>
    <div className="card">
      {!pendingIdentity.length && <small>No identity verification requests are waiting.</small>}
      {pendingIdentity.length > 0 && <table><tbody>
        <tr><th>Creator</th><th>ID type</th><th>NIN</th><th>Document</th><th>Action</th></tr>
        {pendingIdentity.map(u => <tr key={u.id}>
          <td>{u.full_name}<small><br />@{u.username}</small></td>
          <td>{u.identity_document_type?.replaceAll('_', ' ') || '-'}</td>
          <td>{u.nin || '-'}</td>
          <td>
            {u.identity_document_file && <a href={`/api/identity/${u.id}`} target="_blank" rel="noreferrer">View ID / passport / licence</a>}
            {u.identity_document_file && u.identity_selfie_file && ' · '}
            {u.identity_selfie_file && <a href={`/api/identity-selfie/${u.id}`} target="_blank" rel="noreferrer">View selfie</a>}
            {!u.identity_document_file && !u.identity_selfie_file && 'Not submitted'}
          </td>
          <td>
            {u.identity_document_file && <form action={setIdentityStatus} className="inline">
              <input type="hidden" name="id" value={u.id} />
              <input type="hidden" name="status" value="verified" />
              <button>Verify &amp; approve</button>
            </form>}
            {' '}
            {u.identity_status !== 'rejected' && <form action={setIdentityStatus} className="inline">
              <input type="hidden" name="id" value={u.id} />
              <input type="hidden" name="status" value="rejected" />
              <button className="s">Reject</button>
            </form>}
          </td>
        </tr>)}
      </tbody></table>}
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
    <div className="card"><table><tbody><tr><th>User</th><th>Email</th><th>Role / type</th><th>NIN</th><th>Identity verification</th><th>Status</th><th></th></tr>
      {users.map(u => <tr key={u.id}><td><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{u.photo_file && <img src={`/api/avatar/${u.id}`} alt="" className="avatar" />}<div>{u.full_name}{u.username && <div><small>@{u.username}</small></div>}</div></div></td><td>{u.email}</td>
        <td>{u.role}{u.creator_type ? ' / ' + u.creator_type : ''}{u.channel_url && <span> · <a href={u.channel_url} target="_blank" rel="noreferrer">channel</a></span>}</td>
        <td>{u.nin ?? '-'}</td>
        <td>{u.role === 'creator' ? (
          <div>
            <div><b>{u.identity_status || 'pending'}</b>{u.identity_document_type ? ` · ${u.identity_document_type.replace('_', ' ')}` : ''}</div>
            {u.identity_document_file && <a href={`/api/identity/${u.id}`} target="_blank" rel="noreferrer">View document</a>}
            {u.identity_selfie_file && <>{' · '}<a href={`/api/identity-selfie/${u.id}`} target="_blank" rel="noreferrer">View selfie</a></>}
            {u.identity_status !== 'verified' && <form action={setIdentityStatus} className="inline" style={{ marginLeft: 6 }}>
              <input type="hidden" name="id" value={u.id} />
              <input type="hidden" name="status" value="verified" />
              <button className="s">Verify &amp; approve</button>
            </form>}
            {u.identity_status === 'verified' && <form action={setIdentityStatus} className="inline" style={{ marginLeft: 6 }}>
              <input type="hidden" name="id" value={u.id} />
              <input type="hidden" name="status" value="rejected" />
              <button className="s">Reject identity</button>
            </form>}
          </div>
        ) : u.role === 'viewer' ? 'Not required' : 'N/A'}</td>
        <td>{u.status}</td><td>
        <form action={adminResetLink} className="inline"><input type="hidden" name="id" value={u.id} /><button className="s">Reset password</button></form>{' '}
        {u.role !== 'admin' && <form action={setUserStatus} className="inline"><input type="hidden" name="id" value={u.id} /><input type="hidden" name="status" value={u.status === 'active' ? 'suspended' : 'active'} /><button className="s">{u.status === 'active' ? 'Suspend' : 'Activate'}</button></form>}</td></tr>)}
    </tbody></table></div>

    <h3>Platform settings &amp; categories</h3>
    <div className="charts-grid">
      <form action={setCommissionRate} className="card">
        <b>Platform Commission Rate (current: {rate})</b>
        <select name="rate" defaultValue={String(rawRate)}>
          <option value="0.03">3% Admin / 97% Creator</option>
          <option value="0.05">5% Admin / 95% Creator</option>
          <option value="0.1">10% Admin / 90% Creator</option>
          <option value="0.15">15% Admin / 85% Creator</option>
        </select>
        <button>Update commission rate</button>
      </form>
      <div className="card">
        <b>Categories ({cats.length})</b>
        <form action={addCategory} style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <input name="name" placeholder="New category name" style={{ margin: 0, flex: 1 }} required />
          <button>Add</button>
        </form>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {cats.map(c => (
            <form key={c.id} action={deleteCategory} className="inline">
              <input type="hidden" name="id" value={c.id} />
              <button className="s" style={{ padding: '4px 10px', fontSize: 12 }}>{c.name} ✕</button>
            </form>
          ))}
        </div>
      </div>
    </div>

    <h3>Comments moderation ({comments.length})</h3>
    <div className="card"><table><tbody><tr><th>Date</th><th>User</th><th>Video</th><th>Comment</th><th></th></tr>
      {comments.map(c => <tr key={c.id}><td>{new Date(c.created_at).toLocaleDateString()}</td><td>{c.username ? `@${c.username}` : c.full_name}</td><td><Link href={`/video/${c.video_id}`}>{c.video_title}</Link></td><td>{c.body}</td><td>
        <form action={deleteComment} className="inline"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="video_id" value={c.video_id} /><button className="s">Remove</button></form>
      </td></tr>)}
    </tbody></table>{!comments.length && <small>No comments yet.</small>}</div>

    <h3>Recent audit log <Link href="/admin/audit-logs" style={{ fontSize: 14 }}>View all →</Link></h3>
    <div className="card"><table><tbody><tr><th>Time</th><th>Admin</th><th>Action</th><th>Target</th><th>Details</th></tr>
      {logs.map(l => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString()}</td><td>{name(l.admin_id)}</td><td><code>{l.action}</code></td><td><small>{l.target}</small></td><td>{l.details ?? '-'}</td></tr>)}
    </tbody></table></div>
  </div>)
}
