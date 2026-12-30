import Link from 'next/link'
import { redirect } from 'next/navigation'
import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { signOut } from '@/lib/actions'
import { money } from '@/lib/money'

export default async function ProfilePage() {
  const me = await currentUser()
  if (!me) redirect('/login')

  const [[bal], [counts]] = await Promise.all([
    q('select available, withdrawn from creator_balances where creator_id=$1', [me.id]),
    q(
      `select
        (select count(*)::int from videos where creator_id=$1) as uploaded,
        (select count(*)::int from purchases where buyer_id=$1) as unlocked`,
      [me.id]
    ),
  ])

  return (
    <div style={{ maxWidth: 480, margin: '0 auto' }}>
      <div className="card" style={{ textAlign: 'center', padding: '26px 20px' }}>
        {me.photo_file ? (
          <img src={`/api/avatar/${me.id}`} alt="" className="avatar" style={{ width: 84, height: 84, margin: '0 auto 12px', display: 'block' }} />
        ) : (
          <div className="avatar" style={{ width: 84, height: 84, margin: '0 auto 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34 }}>👤</div>
        )}
        <h2 style={{ margin: '0 0 4px' }}>{me.full_name}</h2>
        <small>{me.username ? `@${me.username} · ` : ''}{me.role}</small>
        <div style={{ marginTop: 4 }}><small>{me.email}</small></div>
      </div>

      {me.role === 'creator' && (
        <div className="stats">
          <div className="stat">Uploaded<b>{counts.uploaded}</b></div>
          <div className="stat">Available<b>{money(bal?.available ?? 0)}</b></div>
          <div className="stat">Withdrawn<b>{money(bal?.withdrawn ?? 0)}</b></div>
        </div>
      )}
      {me.role === 'viewer' && (
        <div className="stats">
          <div className="stat">Unlocked Videos<b>{counts.unlocked}</b></div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {me.role === 'creator' && me.identity_status !== 'verified' && (
          <Link href="/verify" className="glass-pill">
            <span className="glass-icon" style={{ background: '#ff9f0a' }}>🪪</span>
            <span className="glass-text">
              <b>Verify creator identity</b>
              <small>{me.identity_status === 'pending' ? 'Pending admin approval' : me.identity_status === 'rejected' ? 'Document rejected - resubmit' : 'Submit passport or licence'}</small>
            </span>
          </Link>
        )}
        {me.role === 'creator' && <Link href="/dashboard" className="glass-pill"><span className="glass-icon" style={{ background: '#0a84ff' }}>📊</span><span className="glass-text"><b>Creator Dashboard</b><small>Earnings, charts &amp; withdrawals</small></span></Link>}
        {me.role === 'creator' && <Link href="/my-videos" className="glass-pill"><span className="glass-icon" style={{ background: '#ff375f' }}>🎬</span><span className="glass-text"><b>My Videos</b><small>Manage your uploads</small></span></Link>}
        {me.role === 'creator' && <Link href="/upload" className="glass-pill"><span className="glass-icon" style={{ background: '#30d158' }}>⬆️</span><span className="glass-text"><b>Upload Video</b><small>Post a new pay-per-view video</small></span></Link>}
        {me.role === 'viewer' && (
          <Link href="/library" className="glass-pill"><span className="glass-icon" style={{ background: '#30d158' }}>📚</span><span className="glass-text"><b>My Library</b><small>Watch your unlocked videos</small></span></Link>
        )}
        {me.role === 'admin' && <Link href="/admin" className="glass-pill"><span className="glass-icon" style={{ background: '#0a84ff' }}>🛡️</span><span className="glass-text"><b>Admin Dashboard</b><small>Approvals, users, revenue &amp; charts</small></span></Link>}
        {me.role === 'admin' && <Link href="/admin/add-user" className="glass-pill"><span className="glass-icon" style={{ background: '#30d158' }}>➕</span><span className="glass-text"><b>Add User</b><small>Create creator, viewer, or admin</small></span></Link>}
        {me.role === 'admin' && <Link href="/admin/audit-logs" className="glass-pill"><span className="glass-icon" style={{ background: '#bf5af2' }}>📋</span><span className="glass-text"><b>Audit Log</b><small>Track all admin activity</small></span></Link>}
        <form action={signOut} style={{ marginTop: 8 }}>
          <button className="s" style={{ width: '100%', padding: '13px 18px' }}>Log out</button>
        </form>
      </div>
    </div>
  )
}
