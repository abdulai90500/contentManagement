import './globals.css'
import Link from 'next/link'
import { currentUser } from '@/lib/auth'
import { signOut } from '@/lib/actions'
import CreatorVerificationGate from '@/app/components/CreatorVerificationGate'

export const metadata = { title: 'Reel Market', description: 'Reel Market creator video marketplace' }
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' as const }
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
      <CreatorVerificationGate role={me.role} identityStatus={me.identity_status}>
      <div className="shell">
        <aside className="sidebar">
          <Link href="/" className="brand">🎬 Reel Market</Link>
          <nav>
            <Link href="/">🏠 Home</Link>
            <Link href="/search">🔍 Search</Link>
            {me.role === 'creator' && me.identity_status === 'verified' && <Link href="/dashboard">📊 Dashboard</Link>}
            {me.role === 'creator' && me.identity_status === 'verified' && <Link href="/my-videos">🎬 My videos</Link>}
            {me.role === 'creator' && me.identity_status === 'verified' && <Link href="/upload">⬆️ Upload</Link>}
            {me.role === 'viewer' && <Link href="/library">📚 My library</Link>}
            {me.role === 'admin' && <Link href="/admin">🛡️ Admin</Link>}
            {me.role === 'admin' && <Link href="/admin/add-user">➕ Add user</Link>}
            {me.role === 'admin' && <Link href="/admin/audit-logs">📋 Audit log</Link>}
            <Link href="/profile">👤 Profile</Link>
          </nav>
          <form action={signOut} className="sb-foot">
            <Link href="/profile" style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fff' }}>
              {me.photo_file && <img src={`/api/avatar/${me.id}`} alt="" className="avatar" />}
              <div>
                <div style={{ fontSize: 13 }}>{me.full_name}</div>
                <small>{me.username ? `@${me.username} · ` : ''}{me.role}</small>
              </div>
            </Link>
            <button className="s">Log out</button>
          </form>
        </aside>

        <header className="mobile-top">
          <Link href="/" className="brand">🎬 Reel Market</Link>
          <Link href="/profile" className="mobile-user">
            {me.photo_file && <img src={`/api/avatar/${me.id}`} alt="" className="avatar" style={{ width: 26, height: 26 }} />}
            <small>{me.username ? `@${me.username}` : me.role}</small>
          </Link>
        </header>

        <main>{children}</main>

        {/* Mobile app bottom icon bar (Home, Search, Role action, Profile) */}
        <nav className="bottom-dock" aria-label="Mobile navigation">
          <Link href="/" className="dock-btn" aria-label="Home">
            <span>🏠</span><small>Home</small>
          </Link>
          <Link href="/search" className="dock-btn" aria-label="Search">
            <span>🔍</span><small>Search</small>
          </Link>
          {me.role === 'creator' && me.identity_status === 'verified' && (
            <Link href="/upload" className="dock-btn dock-accent" aria-label="Upload">
              <span>➕</span><small>Upload</small>
            </Link>
          )}
          {me.role === 'viewer' && (
            <Link href="/library" className="dock-btn" aria-label="Library">
              <span>📚</span><small>Library</small>
            </Link>
          )}
          {me.role === 'admin' && (
            <Link href="/admin" className="dock-btn" aria-label="Admin">
              <span>🛡️</span><small>Admin</small>
            </Link>
          )}
          <Link href="/profile" className="dock-btn" aria-label="Profile">
            {me.photo_file ? <img src={`/api/avatar/${me.id}`} alt="" className="avatar" style={{ width: 24, height: 24 }} /> : <span>👤</span>}
            <small>Profile</small>
          </Link>
        </nav>
      </div>
      </CreatorVerificationGate>
    </body></html>
  )
}
