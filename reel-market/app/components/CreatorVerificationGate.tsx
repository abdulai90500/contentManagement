'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'

export default function CreatorVerificationGate({
  role,
  identityStatus,
  children,
}: {
  role: string
  identityStatus?: string
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const blocked = role === 'creator' && identityStatus !== 'verified'

  useEffect(() => {
    if (blocked && pathname !== '/verify') router.replace('/verify')
  }, [blocked, pathname, router])

  if (blocked && pathname !== '/verify') {
    return (
      <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="card" style={{ maxWidth: 480, width: '100%', textAlign: 'center' }}>
          <h2>Creator verification required</h2>
          <p>Complete identity verification before using creator features.</p>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
