import { resetPassword } from '@/lib/actions'

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token = '', error } = await searchParams
  return (
    <div className="auth-wrap">
      <form action={resetPassword} className="card auth-card">
        <h2>Set a new password</h2>
        {error && <p className="err">{error}</p>}
        <input type="hidden" name="token" value={token} />
        <input name="password" type="password" placeholder="New password (8+ chars)" minLength={8} required />
        <button style={{ width: '100%' }}>Change password</button>
      </form>
    </div>
  )
}
