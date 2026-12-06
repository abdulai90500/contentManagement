import { requestReset } from '@/lib/actions'

export default async function Forgot({ searchParams }: { searchParams: Promise<{ sent?: string; dev_link?: string }> }) {
  const { sent, dev_link } = await searchParams
  return (
    <div className="auth-wrap">
      <form action={requestReset} className="card auth-card">
        <h2>Forgot password</h2>
        {sent ? <p style={{ color: '#6bffb0' }}>If that email is registered, a reset link has been sent. It is valid for 1 hour.</p>
              : <small>Enter your account email and we will send you a reset link.</small>}
        {dev_link && <p className="err">Local testing only (no email service set): <a href={dev_link}>open reset link</a></p>}
        <input name="email" type="email" placeholder="Email" required />
        <button style={{ width: '100%' }}>Send reset link</button>
        <p style={{ textAlign: 'center', marginBottom: 0 }}>
          <small>No email arriving? Ask an admin to generate a reset link. <a href="/login">Back to log in</a></small>
        </p>
      </form>
    </div>
  )
}
