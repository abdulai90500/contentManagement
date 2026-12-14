import Link from 'next/link'
import { q } from '@/lib/db'
import { requireRole } from '@/lib/auth'

const ACTIONS = [
  'admin_login',
  'user_created',
  'user_active',
  'user_suspended',
  'password_reset_link',
  'video_published',
  'video_rejected',
  'video_pending',
  'video_deleted',
  'withdrawal_paid',
  'withdrawal_rejected',
  'refund',
  'comment_deleted',
]

export default async function AuditLogsPage({ searchParams }: { searchParams: Promise<{ q?: string; action?: string }> }) {
  await requireRole('admin')
  const { q: term = '', action = '' } = await searchParams
  const params: unknown[] = []
  const where: string[] = []
  if (term.trim()) {
    params.push(`%${term.trim()}%`)
    const i = params.length
    where.push(`(coalesce(u.full_name,'') ilike $${i} or coalesce(u.email,'') ilike $${i} or coalesce(l.action,'') ilike $${i} or coalesce(l.target,'') ilike $${i} or coalesce(l.details,'') ilike $${i})`)
  }
  if (action && ACTIONS.includes(action)) {
    params.push(action)
    where.push(`l.action=$${params.length}`)
  }
  const [logs, [stats]] = await Promise.all([
    q(`select l.id, l.admin_id, l.action, l.target, l.details, l.created_at, u.full_name as admin_name, u.email as admin_email
       from audit_logs l
       left join users u on u.id = l.admin_id
       ${where.length ? 'where ' + where.join(' and ') : ''}
       order by l.created_at desc
       limit 200`, params),
    q(`select
         count(*)::int as total,
         count(*) filter (where created_at >= now() - interval '24 hours')::int as today,
         count(distinct admin_id)::int as admins
       from audit_logs`),
  ])

  return (<div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
      <h2 style={{ margin: 0 }}>📋 Admin Audit Log</h2>
      <Link href="/admin"><button className="s" type="button">← Back to Admin</button></Link>
    </div>

    <div className="stats">
      <div className="stat">Total events<b>{stats.total}</b></div>
      <div className="stat">Last 24 hours<b>{stats.today}</b></div>
      <div className="stat">Admins recorded<b>{stats.admins}</b></div>
    </div>

    <form className="card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <input name="q" defaultValue={term} placeholder="🔍 Search admin, action, target ID, or details..." style={{ flex: 3, minWidth: 220, margin: 0 }} />
      <select name="action" defaultValue={action} style={{ flex: 1, minWidth: 160, margin: 0 }}>
        <option value="">All actions</option>
        {ACTIONS.map(a => <option key={a} value={a}>{a}</option>)}
      </select>
      <button>Filter</button>
      {(term || action) && <Link href="/admin/audit-logs" className="s" style={{ padding: 9 }}>Clear</Link>}
    </form>

    <div className="card">
      <table>
        <tbody>
          <tr><th>Time</th><th>Admin</th><th>Action</th><th>Target</th><th>Details</th></tr>
          {logs.map(l => (
            <tr key={l.id}>
              <td>{new Date(l.created_at).toLocaleString()}</td>
              <td>{l.admin_name ?? 'System'}{l.admin_email && <div><small>{l.admin_email}</small></div>}</td>
              <td><code>{l.action}</code></td>
              <td><small>{l.target ?? '-'}</small></td>
              <td>{l.details ?? '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!logs.length && <p><small>No audit log entries match your filter.</small></p>}
    </div>
  </div>)
}
