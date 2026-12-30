import { redirect } from 'next/navigation'
import { currentUser } from '@/lib/auth'
import IdentityVerificationForm from './IdentityVerificationForm'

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
      <IdentityVerificationForm
        identityStatus={me.identity_status || 'unverified'}
        submitted={submitted}
        error={error}
      />
    </div>
  )
}
