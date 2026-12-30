'use client'

import { useState } from 'react'
import { submitIdentityVerification } from '@/lib/actions'

async function compressImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file)
  const maxSide = 1600
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not process image')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(value => value ? resolve(value) : reject(new Error('Could not process image')), 'image/jpeg', 0.82)
  })
  return new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' })
}

export default function IdentityVerificationForm({
  identityStatus,
  submitted,
  error,
}: {
  identityStatus: string
  submitted?: string
  error?: string
}) {
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState('')

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setLocalError('')
    try {
      const form = event.currentTarget
      const original = new FormData(form)
      const documentFile = original.get('identity_document')
      const selfieFile = original.get('identity_selfie')
      if (!(documentFile instanceof File) || !(selfieFile instanceof File)) throw new Error('Document and selfie are required')
      if (documentFile.size > 25 * 1024 * 1024 || selfieFile.size > 25 * 1024 * 1024) {
        throw new Error('Each photo must be smaller than 25 MB')
      }
      const prepared = new FormData()
      prepared.set('nin', String(original.get('nin') ?? ''))
      prepared.set('identity_document_type', String(original.get('identity_document_type') ?? ''))
      prepared.set('identity_document', await compressImage(documentFile))
      prepared.set('identity_selfie', await compressImage(selfieFile))
      await submitIdentityVerification(prepared)
    } catch (exception) {
      setLocalError(exception instanceof Error ? exception.message : 'Could not submit verification')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card" style={{ maxWidth: 520, width: '100%' }}>
      <h2>Verify your identity</h2>
      <p>Upload your government-issued passport, national ID card, or driver&apos;s licence. The admin must approve it before you can use creator features.</p>
      {submitted && <p style={{ color: '#6bffb0' }}>Document submitted. Pending admin verification.</p>}
      {(error || localError) && <p className="err">{localError || error}</p>}
      {identityStatus === 'rejected' && <p className="err">Your previous document was rejected. Upload a clear replacement document.</p>}
      {identityStatus === 'pending' && !submitted && <p><b>Status:</b> Pending admin review</p>}
      <input name="nin" placeholder="Identity number (letters and/or numbers)" minLength={6} maxLength={200} pattern="[A-Za-z0-9]{6,200}" required disabled={busy} />
      <select name="identity_document_type" required disabled={busy}>
        <option value="">Choose identity document</option>
        <option value="passport">Passport</option>
        <option value="national_id">National ID card</option>
        <option value="drivers_license">Driver&apos;s licence</option>
      </select>
      <label style={{ display: 'block', marginTop: 10 }}>Identity document photo</label>
      <input name="identity_document" type="file" accept="image/jpeg,image/png,image/webp" required disabled={busy} />
      <label style={{ display: 'block', marginTop: 10 }}>Take or upload a selfie</label>
      <input name="identity_selfie" type="file" accept="image/jpeg,image/png,image/webp" capture="user" required disabled={busy} />
      <button style={{ width: '100%', marginTop: 10 }} disabled={busy}>
        {busy ? 'Preparing and submitting...' : identityStatus === 'rejected' ? 'Resubmit document for verification' : 'Submit for verification'}
      </button>
    </form>
  )
}
