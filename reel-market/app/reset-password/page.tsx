import { resetPassword } from '@/lib/actions'
import PasswordInput from '@/app/components/PasswordInput'

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token = '', error } = await searchParams
  return (
    <div className="auth-wrap">
      <form action={resetPassword} className="card auth-card">
        <h2>Set a new password</h2>
        {error && <p className="err">{error}</p>}
        <input type="hidden" name="token" value={token} />
        <PasswordInput name="password" placeholder="New password (8+ chars)" minLength={8} />
        <PasswordInput name="confirm_password" placeholder="Confirm new password" minLength={8} />
        <button style={{ width: '100%' }}>Change password</button>
      </form>
    </div>
  )
}
