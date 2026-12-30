import { signIn } from '@/lib/actions'
import PasswordInput from '@/app/components/PasswordInput'

export default function SplitLogin({ error, msg }: { error?: string; msg?: string }) {
  return (
    <div className="monime-auth">
      <aside className="monime-auth-visual">
        <a href="/" className="monime-brand" aria-label="Reel Market home">
          <span className="monime-brand-mark">R</span>
          <span>Reel Market</span>
        </a>
        <div className="monime-auth-copy">
          <span className="monime-kicker">REEL MARKET</span>
          <h1>Upload, stream,<br />and earn.</h1>
          <p>Share your videos and grow your audience in Sierra Leone.</p>
        </div>
        <div className="monime-orbit orbit-one" />
        <div className="monime-orbit orbit-two" />
      </aside>
      <main className="monime-auth-form">
        <form action={signIn} className="monime-form-card">
          <div className="monime-mobile-brand">
            <span className="monime-brand-mark">R</span>
            <span>Reel Market</span>
          </div>
          <h2>Welcome back</h2>
          <p className="monime-form-subtitle">Enter your Reel Market email and password</p>
          {error && <p className="err">{error}</p>}
          {msg && <p style={{ color: '#6bffb0' }}>{msg}</p>}
          <label>Email address</label>
          <input name="email" type="email" placeholder="name@example.com" autoComplete="email" required />
          <div className="monime-label-row">
            <label>Password</label>
            <a href="/forgot-password">Forgot password?</a>
          </div>
          <PasswordInput name="password" placeholder="Enter your password" minLength={8} />
          <button className="monime-primary">Log in</button>
          <p className="monime-form-foot">
            Don&apos;t have an account? <a href="/register">Create account</a>
          </p>
        </form>
      </main>
    </div>
  )
}
