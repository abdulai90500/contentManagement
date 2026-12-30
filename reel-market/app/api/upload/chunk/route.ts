import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'
import { Bucket, isAllowedFile, resolveContentType } from '@/lib/storage'

const ALLOWED_BUCKETS: Bucket[] = ['videos', 'previews', 'thumbnails']

export async function POST(req: NextRequest) {
  const me = await currentUser()
  if (!me || (me.role !== 'creator' && me.role !== 'admin')) {
    return NextResponse.json({ error: 'Only creators can upload' }, { status: 403 })
  }
  if (me.role === 'creator' && me.identity_status !== 'verified') {
    return NextResponse.json({ error: 'Identity verification and admin approval are required before uploading' }, { status: 403 })
  }

  const ct = req.headers.get('content-type') || ''
  if (ct.includes('application/json')) {
    const b = await req.json() as {
      action?: string
      bucket?: Bucket
      fileName?: string
      mimeType?: string
      totalBytes?: number
      chunkCount?: number
    }
    if (b.action !== 'init' || !b.bucket || !ALLOWED_BUCKETS.includes(b.bucket)) {
      return NextResponse.json({ error: 'Invalid upload request' }, { status: 400 })
    }
    if (!isAllowedFile(b.bucket, b.fileName || '', b.mimeType || '')) {
      return NextResponse.json({ error: `Unsupported file type for ${b.bucket}` }, { status: 400 })
    }
    const safeName = `${randomUUID()}-${String(b.fileName || 'file').replace(/[^\w.-]/g, '_')}`
    const contentType = resolveContentType(b.fileName || '', b.mimeType || '', b.bucket)
    await q(
      "insert into stored_files(name,bucket,content_type,data_base64,total_bytes,chunk_count) values ($1,$2,$3,'',$4,$5)",
      [safeName, b.bucket, contentType, Math.max(0, Number(b.totalBytes) || 0), Math.max(1, Number(b.chunkCount) || 1)]
    )
    return NextResponse.json({ name: safeName })
  }

  const form = await req.formData()
  const name = String(form.get('name') ?? '')
  const idx = Number(form.get('idx'))
  const byteOffset = Number(form.get('byteOffset'))
  const file = form.get('chunk')
  if (!name || !Number.isInteger(idx) || idx < 0 || !(file instanceof File)) {
    return NextResponse.json({ error: 'Invalid chunk payload' }, { status: 400 })
  }
  const [exists] = await q('select 1 from stored_files where name=$1', [name])
  if (!exists) return NextResponse.json({ error: 'Upload session not found' }, { status: 404 })

  const buf = Buffer.from(await file.arrayBuffer())
  await q(
    `insert into stored_chunks(name,idx,byte_offset,byte_length,data_base64)
     values ($1,$2,$3,$4,$5)
     on conflict (name,idx) do update set byte_offset=$3, byte_length=$4, data_base64=$5`,
    [name, idx, byteOffset, buf.length, buf.toString('base64')]
  )
  return NextResponse.json({ ok: true })
}
