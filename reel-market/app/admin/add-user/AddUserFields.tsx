'use client'
import { useState } from 'react'
import PasswordInput from '@/app/components/PasswordInput'

export default function AddUserFields() {
  const [type, setType] = useState('viewer')
  const isAdmin = type === 'admin'
  const requiresVerification = !isAdmin && type !== 'viewer'
  return (<div>
    <label>User type</label>
    <select name="type" value={type} onChange={e => setType(e.target.value)}>
      <option value="viewer">User (Viewer)</option>
      <option value="content_creator">Content Creator</option>
      <option value="music_video">Music Video</option>
      <option value="movies">Movies</option>
      <option value="documentaries">Documentaries</option>
      <option value="admin">Admin</option>
    </select>
    <input name="name" placeholder="Full name" required />
    <input name="username" placeholder="Username" minLength={3} maxLength={30} required />
    <input name="email" type="email" placeholder="Email" required />
    <PasswordInput name="password" placeholder="Temporary password (8+ chars)" minLength={8} />
    {requiresVerification && (
      <>
        <input name="nin" placeholder="Identity number (letters and/or numbers)" minLength={6} maxLength={200} pattern="[A-Za-z0-9]{6,200}" required />
        <select name="identity_document_type" required>
          <option value="">Choose identity document</option>
          <option value="passport">Passport</option>
          <option value="national_id">National ID</option>
          <option value="drivers_license">Driver's licence</option>
        </select>
        <label>Upload identity document</label>
        <input name="identity_document" type="file" accept="image/*" required />
        <label>Take or upload a selfie</label>
        <input name="identity_selfie" type="file" accept="image/*" capture="user" required />
      </>
    )}
    <label>Upload photo (optional)</label>
    <input name="photo" type="file" accept="image/*" />
  </div>)
}
