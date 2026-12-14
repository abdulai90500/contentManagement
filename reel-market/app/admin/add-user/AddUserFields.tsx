'use client'
import { useState } from 'react'
import PasswordInput from '@/app/components/PasswordInput'

export default function AddUserFields() {
  const [type, setType] = useState('viewer')
  const isAdmin = type === 'admin'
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
    {!isAdmin && <input name="nin" placeholder="National Identification Number (NIN)" minLength={8} maxLength={24} required />}
    <label>Upload photo (optional)</label>
    <input name="photo" type="file" accept="image/*" />
  </div>)
}
