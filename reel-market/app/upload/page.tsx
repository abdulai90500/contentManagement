import { q } from '@/lib/db'
import { requireRole } from '@/lib/auth'
import UploadForm from './UploadForm'

export default async function Upload({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireRole('creator')
  if (me.identity_status !== 'verified') {
    return <div className="card" style={{ maxWidth: 560 }}>
      <h2>Identity verification required</h2>
      <p>Your account must be verified and approved by an admin before you can upload videos.</p>
      <b>Verification status: {me.identity_status === 'pending' ? 'Pending admin review' : me.identity_status === 'rejected' ? 'Rejected - please contact an admin' : 'Not submitted'}</b>
    </div>
  }
  const { error } = await searchParams
  const cats = await q('select id, name from categories order by name')
  const defType = ['content_creator', 'music_video', 'movies', 'documentaries'].includes(me.creator_type ?? '')
    ? me.creator_type!
    : me.creator_type === 'movie' ? 'movies' : 'content_creator'

  return <UploadForm cats={cats} defType={defType} initialError={error} />
}
