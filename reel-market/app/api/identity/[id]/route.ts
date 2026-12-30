import { NextRequest, NextResponse } from 'next/server'
import { q } from '@/lib/db'
import { requireRole } from '@/lib/auth'
import { serveStored } from '@/lib/storage'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await requireRole('admin')
  const { id } = await params
  const [u] = await q('select identity_document_file from users where id=$1', [id])
  if (!u?.identity_document_file) return new NextResponse('Not found', { status: 404 })
  return serveStored(_req, 'identity_documents', u.identity_document_file)
}
