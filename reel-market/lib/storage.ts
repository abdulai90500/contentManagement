import { mkdir, writeFile, stat } from 'fs/promises'
import { createReadStream } from 'fs'
import { Readable } from 'stream'
import path from 'path'
import { randomUUID } from 'crypto'

// Storage adapter. Local disk for development (files live in ./.storage, never served statically).
// For production replace saveFile/serveFile with Cloudflare R2 / S3 (signed URLs); callers don't change.
export type Bucket = 'videos' | 'previews' | 'thumbnails' | 'avatars'
const ROOT = path.join(process.cwd(), '.storage')
export const filePath = (b: Bucket, name: string) => path.join(ROOT, b, path.basename(name))

export async function saveFile(bucket: Bucket, file: FormDataEntryValue | null): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null
  const ok = bucket === 'thumbnails' || bucket === 'avatars' ? file.type.startsWith('image/') : file.type.startsWith('video/')
  if (!ok) throw new Error(`Invalid file type for ${bucket}`)
  const name = `${randomUUID()}-${file.name.replace(/[^\w.-]/g, '_')}`
  await mkdir(path.join(ROOT, bucket), { recursive: true })
  await writeFile(filePath(bucket, name), Buffer.from(await file.arrayBuffer()))
  return name
}

const TYPES: Record<string, string> = { '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' }

// Streams a file with HTTP Range support so browsers can seek.
export async function serveFile(req: Request, p: string, downloadName?: string) {
  let st
  try { st = await stat(p) } catch { return new Response('Not found', { status: 404 }) }
  let start = 0, end = st.size - 1, status = 200
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') ?? '')
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(+m[2], end) } else { start = Math.max(st.size - +m[2], 0) }
    if (start > end) return new Response('Bad range', { status: 416 })
    status = 206
  }
  const headers: Record<string, string> = {
    'Content-Type': TYPES[path.extname(p).toLowerCase()] ?? 'application/octet-stream',
    'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1), 'Cache-Control': 'private, no-store',
  }
  if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`
  if (downloadName) headers['Content-Disposition'] = `attachment; filename="${downloadName.replace(/"/g, '')}"`
  return new Response(Readable.toWeb(createReadStream(p, { start, end })) as ReadableStream, { status, headers })
}
