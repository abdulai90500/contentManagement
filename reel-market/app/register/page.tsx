import { signUp } from '@/lib/actions'
export default async function Register({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  return (<form action={signUp} className="card" style={{ maxWidth: 400, margin: 'auto' }}>
    <h2>Create account</h2>{error && <p className="err">{error}</p>}
    <input name="name" placeholder="Full name" required />
    <input name="email" type="email" placeholder="Email" required />
    <input name="password" type="password" placeholder="Password (8+ chars)" minLength={8} required />
    <select name="role"><option value="viewer">Viewer – watch &amp; buy</option><option value="creator">Creator – upload &amp; earn</option></select>
    <button>Register</button>
  </form>)
}
