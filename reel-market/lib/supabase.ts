import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { createClient as createAdmin } from '@supabase/supabase-js'
import { cookies } from 'next/headers'

export async function supabase() {
  const jar = await cookies()
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
        try { list.forEach(c => jar.set(c.name, c.value, c.options)) } catch {}
      },
    },
  })
}

// Service role: server-only, bypasses RLS. Used solely to finalize verified payments.
export const service = () =>
  createAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })

export async function currentProfile() {
  const sb = await supabase()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return null
  const { data } = await sb.from('profiles').select('*').eq('id', user.id).single()
  return data as { id: string; full_name: string; role: 'admin' | 'creator' | 'viewer'; status: string } | null
}

export async function requireRole(...roles: string[]) {
  const p = await currentProfile()
  if (!p || p.status !== 'active' || !roles.includes(p.role)) throw new Error('Forbidden')
  return p
}
