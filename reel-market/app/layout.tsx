import './globals.css'
import Link from 'next/link'
import { currentProfile } from '@/lib/supabase'
import { signOut } from '@/lib/actions'

export const metadata = { title: 'Reel Market', description: 'Creator video marketplace' }
export const dynamic = 'force-dynamic'

export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await currentProfile()
  return (
    <html lang="en"><body>
      <header>
        <Link href="/"><b>🎬 Reel Market</b></Link>
        <nav>
          {me?.role === 'creator' && <Link href="/dashboard">Dashboard</Link>}
          {me?.role === 'viewer' && <Link href="/library">My library</Link>}
          {me?.role === 'admin' && <Link href="/admin">Admin</Link>}
          {me ? <form action={signOut}><button className="s">Log out ({me.full_name || me.role})</button></form>
              : <><Link href="/login">Log in</Link><Link href="/register">Register</Link></>}
        </nav>
      </header>
      <main>{children}</main>
    </body></html>
  )
}
