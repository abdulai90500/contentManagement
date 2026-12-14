import { NextRequest } from 'next/server'
import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { serveStored } from '@/lib/storage'
import { verifyPlaybackToken } from '@/lib/playback'

// Protected streaming & paid-only download delivery with short-lived signed tokens.
//  kind=thumb    : public for published videos (owner/admin can see any)
//  kind=preview  : streaming-only preview with signed token
//  kind=full     : streaming-only full video; requires verified purchase (or owner/admin) + signed token
//  kind=download : paid-only download; requires verified purchase (or owner/admin) + signed download token
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 })
  const [v] = await q('select * from videos where id=$1', [id])
  if (!v) return new Response('Not found', { status: 404 })
  const me = await currentUser()
  const privileged = !!me && (me.role === 'admin' || me.id === v.creator_id)
  const token = req.nextUrl.searchParams.get('token')

  if (kind === 'thumb') {
    if (v.status !== 'published' && !privileged) return new Response('Not found', { status: 404 })
    return v.thumbnail_file ? serveStored(req, 'thumbnails', v.thumbnail_file) : new Response('Not found', { status: 404 })
  }

  if (kind === 'preview') {
    if (v.status !== 'published' && !privileged) return new Response('Not found', { status: 404 })
    if (!fromOurPlayer(req)) return new Response('Streaming only', { status: 403 })
    if (!verifyPlaybackToken(token, id, me?.id ?? 'guest', 'preview')) return new Response('Playback token expired', { status: 403 })
    const previewBucket = v.preview_file ? 'previews' : 'videos'
    const previewFile = v.preview_file || v.video_file
    return previewFile ? serveStored(req, previewBucket, previewFile) : new Response('Not found', { status: 404 })
  }

  if (kind !== 'full' && kind !== 'download') return new Response('Not found', { status: 404 })
  if (!v.video_file) return new Response('Not found', { status: 404 })
  if (!me) return new Response('Login required', { status: 401 })
  let allowed = privileged
  if (!allowed) allowed = (await q('select 1 from purchases where video_id=$1 and buyer_id=$2', [id, me.id])).length > 0
  if (!allowed) return new Response('Purchase required', { status: 403 })

  if (kind === 'download') {
    if (!verifyPlaybackToken(token, id, me.id, 'download')) return new Response('Download link expired', { status: 403 })
    const safeTitle = String(v.title || 'video').replace(/[^\w.-]+/g, '_')
    return serveStored(req, 'videos', v.video_file, `${safeTitle}.mp4`)
  }

  if (!fromOurPlayer(req)) return new Response('Streaming only', { status: 403 })
  if (!verifyPlaybackToken(token, id, me.id, 'full')) return new Response('Playback token expired', { status: 403 })
  return serveStored(req, 'videos', v.video_file)
}

function fromOurPlayer(req: Request) {
  const dest = req.headers.get('sec-fetch-dest'), site = req.headers.get('sec-fetch-site')
  return dest === 'video' && site === 'same-origin'
}
