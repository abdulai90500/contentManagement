import { signIn } from '@/lib/actions'
import PasswordInput from '@/app/components/PasswordInput'

export default function SplitLogin({ error, msg }: { error?: string; msg?: string }) {
  return (
    <div className="split">
      <div className="split-img">
        <img src="/hero.jpg" alt="Reel Market creators" />
        <div className="split-overlay">
          <h1>🎬 Reel Market</h1>
          <p>Upload, stream, and earn from your videos in Sierra Leone.</p>
        </div>
      </div>
      <div className="split-form">
        <form action={signIn} className="card auth-card">
          <h2>Welcome back</h2>
          <small style={{ display: 'block', marginBottom: 12 }}>Log in to your Reel Market account</small>
          {error && <p className="err">{error}</p>}
          {msg && <p style={{ color: '#6bffb0' }}>{msg}</p>}
          <input name="email" placeholder="Email or username" required />
          <PasswordInput name="password" placeholder="Password" />
          <button style={{ width: '100%' }}>Log in</button>
          <p style={{ textAlign: 'center', marginBottom: 0 }}>
            <small><a href="/forgot-password">Forgot password?</a> · <a href="/register">Create account</a></small>
          </p>
        </form>
      </div>
    </div>
  )
}
