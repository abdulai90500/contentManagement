'use client'

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main style={{ minHeight: '80vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div className="card" style={{ maxWidth: 520, width: '100%', textAlign: 'center' }}>
        <h2>We couldn&apos;t load this page</h2>
        <p>The server temporarily could not complete your request. Please try again.</p>
        <button type="button" onClick={() => reset()}>Try again</button>
      </div>
    </main>
  )
}
