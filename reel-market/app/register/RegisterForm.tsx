'use client'
import { useState } from 'react'
import { signUp } from '@/lib/actions'
import PasswordInput from '@/app/components/PasswordInput'

const OPTIONS = [
  { v: 'viewer', label: 'Viewer: watch & buy videos' },
  { v: 'content_creator', label: 'Content Creator: upload & sell videos' },
  { v: 'movie', label: 'Movie Maker: sell films & series' },
  { v: 'youtuber', label: 'YouTuber: earn from premium videos' },
]

export default function RegisterForm({ initialType, error }: { initialType: string; error?: string }) {
  const [type, setType] = useState(OPTIONS.some(o => o.v === initialType) ? initialType : 'viewer')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const mismatch = pw2.length > 0 && pw !== pw2
  return (
    <div className="auth-wrap">
      <form
        action={signUp}
        className="card auth-card"
        onSubmit={e => { if (pw !== pw2) e.preventDefault() }}
      >
        <h2>Create account</h2>
        {error && <p className="err">{error}</p>}
        <label>Register as</label>
        <select name="type" value={type} onChange={e => setType(e.target.value)}>
          {OPTIONS.map(o => <option key={o.v} value={o.v}>{o.label}</option>)}
        </select>
        <input name="name" placeholder="Full name" required />
        <input name="username" placeholder="Username (e.g. mariama_sl)" minLength={3} maxLength={30} required />
        <input name="email" type="email" placeholder="Email" required />
        <PasswordInput name="password" placeholder="Password (8+ chars)" minLength={8} value={pw} onChange={setPw} />
        <PasswordInput name="confirm_password" placeholder="Confirm password" minLength={8} value={pw2} onChange={setPw2} />
        {mismatch && <p className="err" style={{ marginTop: 0 }}>Passwords do not match.</p>}
        <input name="nin" placeholder="National Identification Number (NIN)" minLength={8} maxLength={24} required />
        <small>Required for verification. Only platform admins can see your NIN.</small>
        <label style={{ display: 'block', marginTop: 10 }}>Upload photo</label>
        <input name="photo" type="file" accept="image/*" />
        {type === 'youtuber' && <input name="channel_url" type="url" placeholder="YouTube channel link (https://youtube.com/@yourchannel)" />}
        <button style={{ marginTop: 10, width: '100%' }} disabled={mismatch}>Create account</button>
        <p style={{ textAlign: 'center', marginBottom: 0 }}><small>Already registered? <a href="/login">Log in</a></small></p>
      </form>
    </div>
  )
}
