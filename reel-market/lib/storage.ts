import { mkdir, writeFile, stat } from 'fs/promises'
import { createReadStream } from 'fs'
import { Readable } from 'stream'
import path from 'path'
import { randomUUID } from 'crypto'
import { q } from './db'

// Storage adapter:
// - On Vercel (read-only /var/task) and for avatars/thumbnails: stores files in Postgres (stored_files).
// - Locally for videos/previews: stores files in ./.storage so large files stay off the DB.
// For large production videos on Vercel, swap this adapter to Cloudflare R2 / S3 / Vercel Blob.
export type Bucket = 'videos' | 'previews' | 'thumbnails' | 'avatars'
const ROOT = path.join(process.cwd(), '.storage')
const useDb = (b: Bucket) => Boolean(process.env.VERCEL) || b === 'avatars' || b === 'thumbnails'
export const filePath = (b: Bucket, name: string) => path.join(ROOT, b, path.basename(name))

const TYPES: Record<string, string> = {
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif',
}

export async function saveFile(bucket: Bucket, file: FormDataEntryValue | null): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null
  const ok = bucket === 'thumbnails' || bucket === 'avatars' ? file.type.startsWith('image/') : file.type.startsWith('video/')
  if (!ok) throw new Error(`Invalid file type for ${bucket}`)
  const name = `${randomUUID()}-${file.name.replace(/[^\w.-]/g, '_')}`
  const buf = Buffer.from(await file.arrayBuffer())
  if (useDb(bucket)) {
    const type = file.type || TYPES[path.extname(name).toLowerCase()] || 'application/octet-stream'
    await q('insert into stored_files(name,bucket,content_type,data_base64) values ($1,$2,$3,$4)', [name, bucket, type, buf.toString('base64')])
    return name
  }
  await mkdir(path.join(ROOT, bucket), { recursive: true })
  await writeFile(filePath(bucket, name), buf)
  return name
}

function serveBuffer(req: Request, buf: Buffer, contentType: string, downloadName?: string) {
  let start = 0, end = buf.length - 1, status = 200
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') ?? '')
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(+m[2], end) } else { start = Math.max(buf.length - +m[2], 0) }
    if (start > end) return new Response('Bad range', { status: 416 })
    status = 206
  }
  const slice = buf.subarray(start, end + 1)
  const headers: Record<string, string> = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Content-Length': String(slice.length),
    'Cache-Control': 'private, no-store',
  }
  if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${buf.length}`
  if (downloadName) headers['Content-Disposition'] = `attachment; filename="${downloadName.replace(/"/g, '')}"`
  return new Response(new Uint8Array(slice), { status, headers })
}

// Streams a file from DB or local disk with HTTP Range support so browsers can seek.
export async function serveStored(req: Request, bucket: Bucket, name: string, downloadName?: string) {
  const safe = path.basename(name)
  if (!useDb(bucket)) {
    const p = filePath(bucket, safe)
    try {
      const st = await stat(p)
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
    } catch { /* fall through to DB */ }
  }
  const [row] = await q('select content_type, data_base64 from stored_files where name=$1 and bucket=$2', [safe, bucket])
  if (!row) return new Response('Not found', { status: 404 })
  return serveBuffer(req, Buffer.from(row.data_base64, 'base64'), row.content_type, downloadName)
}
