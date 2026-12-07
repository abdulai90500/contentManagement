import './globals.css'
import Link from 'next/link'
import { currentUser } from '@/lib/auth'
import { signOut } from '@/lib/actions'

export const metadata = { title: 'Reel Market', description: 'Creator video marketplace' }
export const dynamic = 'force-dynamic'

export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await currentUser()
  if (!me) {
    return (
      <html lang="en"><body>{children}</body></html>
    )
  }
  return (
    <html lang="en"><body>
      <div className="shell">
        <aside className="sidebar">
          <Link href="/" className="brand">🎬 Reel Market</Link>
          <nav>
            <Link href="/">🏠 Home / Search</Link>
            {me.role === 'creator' && <>
              <Link href="/dashboard">📊 My dashboard</Link>
              <Link href="/my-videos">🎬 My videos</Link>
              <Link href="/upload">⬆️ Upload video</Link>
            </>}
            {me.role === 'viewer' && <Link href="/library">📚 My library</Link>}
            {me.role === 'admin' && <>
              <Link href="/admin">🛡️ Admin</Link>
              <Link href="/admin/add-user">➕ Add user</Link>
              <Link href="/admin/audit-logs">📋 Audit log</Link>
            </>}
          </nav>
          <form action={signOut} className="sb-foot">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {me.photo_file && <img src={`/api/avatar/${me.id}`} alt="" className="avatar" />}
              <div>
                <div style={{ fontSize: 13 }}>{me.full_name}</div>
                <small>{me.username ? `@${me.username} · ` : ''}{me.role}</small>
              </div>
            </div>
            <button className="s">Log out</button>
          </form>
        </aside>
        <main>{children}</main>
      </div>
    </body></html>
  )
}
