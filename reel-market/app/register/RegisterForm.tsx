'use client'
import { useState } from 'react'
import { signUp } from '@/lib/actions'
import PasswordInput from '@/app/components/PasswordInput'

const META: Record<string, { title: string; sub: string; icon: string; color: string }> = {
  viewer: { title: 'User Register', sub: 'Watch, pay & download videos', icon: '👤', color: '#0a84ff' },
  content_creator: { title: 'Content Creator', sub: 'Short videos · TikTok style', icon: '📱', color: '#ff9f0a' },
  music_video: { title: 'Music Video Creator', sub: 'Music videos · YouTube style', icon: '🎵', color: '#ff375f' },
  movies: { title: 'Movies Creator', sub: 'Movies & series · Netflix style', icon: '🎬', color: '#30d158' },
  documentaries: { title: 'Documentaries Creator', sub: 'Documentaries · Netflix style', icon: '🎥', color: '#bf5af2' },
}

export default function RegisterForm({ initialType, error }: { initialType?: string; error?: string }) {
  const validInitial = initialType && META[initialType] ? initialType : ''
  const [type, setType] = useState(validInitial)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const mismatch = pw2.length > 0 && pw !== pw2
  const requiresVerification = type !== '' && type !== 'viewer'

  if (!type) {
    return (
      <div className="monime-auth monime-register">
        <aside className="monime-auth-visual">
          <a href="/" className="monime-brand" aria-label="Reel Market home">
            <span className="monime-brand-mark">R</span>
            <span>Reel Market</span>
          </a>
          <div className="monime-auth-copy">
            <span className="monime-kicker">START GROWING TODAY</span>
            <h1>Upload, stream,<br />and earn.</h1>
            <p>Create your Reel Market account and share videos with audiences across Sierra Leone.</p>
          </div>
          <div className="monime-orbit orbit-one" />
          <div className="monime-orbit orbit-two" />
        </aside>
        <main className="monime-auth-form">
        <div className="glass-panel monime-register-panel">
          <div className="glass-header">
            <h2>Sign up</h2>
            <small>Choose your account type</small>
          </div>
          {error && <p className="err" style={{ textAlign: 'center' }}>{error}</p>}

          <button type="button" className="glass-pill" onClick={() => setType('viewer')}>
            <span className="glass-icon" style={{ background: '#0a84ff' }}>👤</span>
            <span className="glass-text">
              <b>User</b>
              <small>Watch, pay &amp; download videos</small>
            </span>
          </button>

          <div className="glass-grid">
            <button type="button" className="glass-tile" onClick={() => setType('content_creator')}>
              <span className="glass-icon" style={{ background: '#ff9f0a' }}>📱</span>
              <span className="glass-text">
                <b>Content Creator</b>
                <small>Short · TikTok</small>
              </span>
            </button>
            <button type="button" className="glass-tile" onClick={() => setType('music_video')}>
              <span className="glass-icon" style={{ background: '#ff375f' }}>🎵</span>
              <span className="glass-text">
                <b>Music Video</b>
                <small>YouTube style</small>
              </span>
            </button>
            <button type="button" className="glass-tile" onClick={() => setType('movies')}>
              <span className="glass-icon" style={{ background: '#30d158' }}>🎬</span>
              <span className="glass-text">
                <b>Movies</b>
                <small>Netflix style</small>
              </span>
            </button>
            <button type="button" className="glass-tile" onClick={() => setType('documentaries')}>
              <span className="glass-icon" style={{ background: '#bf5af2' }}>🎥</span>
              <span className="glass-text">
                <b>Documentaries</b>
                <small>Netflix style</small>
              </span>
            </button>
          </div>

          <p className="glass-foot">
            <small>Already registered? <a href="/login">Log in</a></small>
          </p>
        </div>
        </main>
      </div>
    )
  }

  const info = META[type]
  return (
    <div className="monime-auth monime-register">
      <aside className="monime-auth-visual">
        <a href="/" className="monime-brand" aria-label="Reel Market home">
          <span className="monime-brand-mark">R</span>
          <span>Reel Market</span>
        </a>
        <div className="monime-auth-copy">
          <span className="monime-kicker">CREATE YOUR ACCOUNT</span>
          <h1>Your videos.<br />Your audience.</h1>
          <p>Join Reel Market and start sharing, watching, and earning.</p>
        </div>
        <div className="monime-orbit orbit-one" />
        <div className="monime-orbit orbit-two" />
      </aside>
      <main className="monime-auth-form monime-register-form">
      <form
        action={signUp}
        className="glass-panel glass-form monime-signup-form"
        onSubmit={e => { if (pw !== pw2) e.preventDefault() }}
      >
        <div className="glass-form-top">
          <button type="button" className="glass-back" onClick={() => setType('')}>← Back</button>
          <span className="glass-icon" style={{ background: info.color }}>{info.icon}</span>
        </div>
        <h2 style={{ margin: '8px 0 2px' }}>{info.title}</h2>
        <small style={{ display: 'block', marginBottom: 14 }}>{info.sub}</small>
        {error && <p className="err">{error}</p>}

        <input type="hidden" name="type" value={type} />
        <input name="name" placeholder="Full name" required />
        <input name="username" placeholder="Username (e.g. mariama_sl)" minLength={3} maxLength={30} required />
        <input name="email" type="email" placeholder="Email" required />
        <PasswordInput name="password" placeholder="Password (8+ chars)" minLength={8} value={pw} onChange={setPw} />
        <PasswordInput name="confirm_password" placeholder="Confirm password" minLength={8} value={pw2} onChange={setPw2} />
        {mismatch && <p className="err" style={{ marginTop: 0 }}>Passwords do not match.</p>}
        {requiresVerification && (
          <>
            <input name="nin" placeholder="Identity number (letters and/or numbers)" minLength={6} maxLength={200} pattern="[A-Za-z0-9]{6,200}" required />
            <select name="identity_document_type" required>
              <option value="">Choose identity document</option>
              <option value="passport">Passport</option>
              <option value="national_id">National ID</option>
              <option value="drivers_license">Driver's licence</option>
            </select>
            <label style={{ display: 'block', marginTop: 10, fontSize: 13 }}>Upload identity document</label>
            <input name="identity_document" type="file" accept="image/*" required />
            <label style={{ display: 'block', marginTop: 10, fontSize: 13 }}>Take or upload a selfie</label>
            <input name="identity_selfie" type="file" accept="image/*" capture="user" required />
            <small>Creator verification is reviewed and approved by an admin before video uploads are allowed.</small>
          </>
        )}
        <label style={{ display: 'block', marginTop: 10, fontSize: 13 }}>Upload photo</label>
        <input name="photo" type="file" accept="image/*" />

        <button style={{ marginTop: 12, width: '100%', borderRadius: 14, padding: '12px 16px', fontWeight: 600 }} disabled={mismatch}>
          Create account
        </button>
        <p className="glass-foot">
          <small>Already registered? <a href="/login">Log in</a></small>
        </p>
      </form>
      </main>
    </div>
  )
}
