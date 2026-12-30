import { q } from '@/lib/db'
import { requireVerifiedCreator } from '@/lib/auth'
import UploadForm from './UploadForm'

export default async function Upload({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireVerifiedCreator()
  const { error } = await searchParams
  const cats = await q('select id, name from categories order by name')
  const defType = ['content_creator', 'music_video', 'movies', 'documentaries'].includes(me.creator_type ?? '')
    ? me.creator_type!
    : me.creator_type === 'movie' ? 'movies' : 'content_creator'

  return <UploadForm cats={cats} defType={defType} initialError={error} />
}
