import path from 'path'
import { randomUUID } from 'crypto'
import { q } from './db'

// Online Neon Postgres storage adapter (works on Vercel and locally with chunked streaming).
export type Bucket = 'videos' | 'previews' | 'thumbnails' | 'avatars' | 'identity_documents' | 'identity_selfies'

const TYPES: Record<string, string> = {
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska', '.3gp': 'video/3gpp',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif',
}
const VIDEO_EXTS = new Set(['.mp4', '.m4v', '.webm', '.mov', '.mkv', '.avi', '.3gp'])
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'])

export function isAllowedFile(bucket: Bucket, fileName: string, mimeType: string) {
  const ext = path.extname(fileName || '').toLowerCase()
  if (bucket === 'thumbnails' || bucket === 'avatars' || bucket === 'identity_documents' || bucket === 'identity_selfies') {
    return mimeType.startsWith('image/') || IMAGE_EXTS.has(ext)
  }
  return mimeType.startsWith('video/') || VIDEO_EXTS.has(ext)
}

export function resolveContentType(fileName: string, mimeType: string, bucket: Bucket) {
  if (mimeType && mimeType !== 'application/octet-stream') return mimeType
  return TYPES[path.extname(fileName || '').toLowerCase()] || (bucket === 'thumbnails' || bucket === 'avatars' || bucket === 'identity_documents' || bucket === 'identity_selfies' ? 'image/jpeg' : 'video/mp4')
}

export async function saveFile(bucket: Bucket, file: FormDataEntryValue | null): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null
  if (!isAllowedFile(bucket, file.name, file.type)) throw new Error(`Invalid file type for ${bucket}`)
  const name = `${randomUUID()}-${file.name.replace(/[^\w.-]/g, '_')}`
  const buf = Buffer.from(await file.arrayBuffer())
  const type = resolveContentType(file.name, file.type, bucket)
  await q(
    'insert into stored_files(name,bucket,content_type,data_base64,total_bytes,chunk_count) values ($1,$2,$3,$4,$5,0)',
    [name, bucket, type, buf.toString('base64'), buf.length]
  )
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

const MAX_RANGE_BYTES = 2 * 1024 * 1024

// Streams a file from Neon Postgres with HTTP Range support and chunked streaming.
export async function serveStored(req: Request, bucket: Bucket, name: string, downloadName?: string) {
  const safe = path.basename(name)
  const [row] = await q(
    'select content_type, data_base64, total_bytes, chunk_count from stored_files where name=$1 and bucket=$2',
    [safe, bucket]
  )
  if (!row) return new Response('Not found', { status: 404 })

  const chunkCount = Number(row.chunk_count || 0)
  if (chunkCount === 0) {
    return serveBuffer(req, Buffer.from(row.data_base64, 'base64'), row.content_type, downloadName)
  }

  const total = Number(row.total_bytes || 0)
  if (total <= 0) return new Response('Not found', { status: 404 })

  const rangeHeader = req.headers.get('range')
  if (rangeHeader) {
    const m = /bytes=(\d*)-(\d*)/.exec(rangeHeader)
    let start = 0, end = total - 1
    if (m && (m[1] || m[2])) {
      if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(+m[2], total - 1) }
      else { start = Math.max(total - +m[2], 0) }
    }
    if (start > end || start >= total) return new Response('Bad range', { status: 416 })
    // Keep each HTTP 206 response <= 2 MB so it never hits serverless buffered limits.
    end = Math.min(end, start + MAX_RANGE_BYTES - 1)

    const chunks = await q(
      `select idx, byte_offset, byte_length, data_base64 from stored_chunks
       where name=$1 and byte_offset <= $2 and (byte_offset + byte_length - 1) >= $3
       order by idx`,
      [safe, end, start]
    )
    const parts: Buffer[] = []
    for (const c of chunks) {
      const cBuf = Buffer.from(c.data_base64, 'base64')
      const cStart = Number(c.byte_offset)
      const sliceStart = Math.max(0, start - cStart)
      const sliceEnd = Math.min(cBuf.length, end - cStart + 1)
      if (sliceEnd > sliceStart) parts.push(cBuf.subarray(sliceStart, sliceEnd))
    }
    const out = Buffer.concat(parts)
    const headers: Record<string, string> = {
      'Content-Type': row.content_type,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(out.length),
      'Content-Range': `bytes ${start}-${start + out.length - 1}/${total}`,
      'Cache-Control': 'private, no-store',
    }
    if (downloadName) headers['Content-Disposition'] = `attachment; filename="${downloadName.replace(/"/g, '')}"`
    return new Response(new Uint8Array(out), { status: 206, headers })
  }

  // Full download / un-ranged stream: pull one chunk at a time from Neon into a ReadableStream.
  let idx = 0
  const stream = new ReadableStream({
    async pull(controller) {
      if (idx >= chunkCount) {
        controller.close()
        return
      }
      const [c] = await q('select data_base64 from stored_chunks where name=$1 and idx=$2', [safe, idx])
      idx++
      if (c) controller.enqueue(new Uint8Array(Buffer.from(c.data_base64, 'base64')))
    },
  })
  const headers: Record<string, string> = {
    'Content-Type': row.content_type,
    'Accept-Ranges': 'bytes',
    'Content-Length': String(total),
    'Cache-Control': 'private, no-store',
  }
  if (downloadName) headers['Content-Disposition'] = `attachment; filename="${downloadName.replace(/"/g, '')}"`
  return new Response(stream, { status: 200, headers })
}
