import { signIn } from '@/lib/actions'
export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  return (<form action={signIn} className="card" style={{ maxWidth: 400, margin: 'auto' }}>
    <h2>Log in</h2>{error && <p className="err">{error}</p>}
    <input name="email" type="email" placeholder="Email" required />
    <input name="password" type="password" placeholder="Password" required />
    <button>Log in</button>
  </form>)
}
