import { redirect } from 'next/navigation'
import { currentUser } from '@/lib/auth'
import { submitIdentityVerification } from '@/lib/actions'

export default async function VerifyIdentity({
  searchParams,
}: {
  searchParams: Promise<{ submitted?: string; error?: string }>
}) {
  const me = await currentUser()
  if (!me) redirect('/login')
  if (me.role !== 'creator') redirect(me.role === 'admin' ? '/admin' : '/')
  if (me.identity_status === 'verified') redirect('/dashboard')
  const { submitted, error } = await searchParams

  return (
    <div style={{ minHeight: '80vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <form action={submitIdentityVerification} className="card" style={{ maxWidth: 520, width: '100%' }}>
        <h2>Verify your identity</h2>
        <p>Upload your government-issued passport, national ID card, or driver&apos;s licence. The admin must approve it before you can use creator features.</p>
        {submitted && <p style={{ color: '#6bffb0' }}>Document submitted. Pending admin verification.</p>}
        {error && <p className="err">{error}</p>}
        {me.identity_status === 'rejected' && (
          <p className="err">Your previous document was rejected. Upload a clear replacement document.</p>
        )}
        {me.identity_status === 'pending' && !submitted && (
          <p><b>Status:</b> Pending admin review</p>
        )}
        <input name="nin" placeholder="Identity number (letters and/or numbers)" minLength={6} maxLength={200} pattern="[A-Za-z0-9]{6,200}" required />
        <select name="identity_document_type" required>
          <option value="">Choose identity document</option>
          <option value="passport">Passport</option>
          <option value="national_id">National ID card</option>
          <option value="drivers_license">Driver&apos;s licence</option>
        </select>
        <label style={{ display: 'block', marginTop: 10 }}>Identity document photo</label>
        <input name="identity_document" type="file" accept="image/*" required />
        <label style={{ display: 'block', marginTop: 10 }}>Take or upload a selfie</label>
        <input name="identity_selfie" type="file" accept="image/*" capture="user" required />
        <button style={{ width: '100%', marginTop: 10 }}>
          {me.identity_status === 'rejected' ? 'Resubmit document for verification' : 'Submit for verification'}
        </button>
      </form>
    </div>
  )
}
