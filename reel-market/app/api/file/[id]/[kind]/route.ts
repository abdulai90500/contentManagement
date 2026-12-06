import { NextRequest } from 'next/server'
import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { filePath, serveFile } from '@/lib/storage'

// Access-controlled file delivery.
//  kind=thumb|preview : public for published videos (owner/admin can see any)
//  kind=full|download : only owner, admin, or a buyer. download also needs allow_download.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 })
  const [v] = await q('select * from videos where id=$1', [id])
  if (!v) return new Response('Not found', { status: 404 })
  const me = await currentUser()
  const privileged = !!me && (me.role === 'admin' || me.id === v.creator_id)

  if (kind === 'thumb' || kind === 'preview') {
    if (v.status !== 'published' && !privileged) return new Response('Not found', { status: 404 })
    const f = kind === 'thumb' ? v.thumbnail_file : v.preview_file
    if (kind === 'preview' && !fromOurPlayer(req)) return new Response('Streaming only', { status: 403 })
    return f ? serveFile(req, filePath(kind === 'thumb' ? 'thumbnails' : 'previews', f)) : new Response('Not found', { status: 404 })
  }
  if (kind !== 'full' && kind !== 'download') return new Response('Not found', { status: 404 })
  if (!v.video_file) return new Response('Not found', { status: 404 })
  let allowed = privileged
  if (!allowed && me) allowed = (await q('select 1 from purchases where video_id=$1 and buyer_id=$2', [id, me.id])).length > 0
  if (!allowed) return new Response('Purchase required', { status: 403 })
  if (kind === 'download' && !v.allow_download && !privileged) return new Response('Downloads disabled', { status: 403 })
  // Full video: stream-only. Must be requested by a <video> tag on our own site,
  // so pasting the URL into a tab, download managers, curl, or other websites are refused.
  if (kind === 'full' && !fromOurPlayer(req)) return new Response('Streaming only', { status: 403 })
  return serveFile(req, filePath('videos', v.video_file), kind === 'download' ? `${v.title}.mp4` : undefined)
}

function fromOurPlayer(req: Request) {
  const dest = req.headers.get('sec-fetch-dest'), site = req.headers.get('sec-fetch-site')
  return dest === 'video' && site === 'same-origin'
}

