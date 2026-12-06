import { NextRequest } from 'next/server'
import { q } from '@/lib/db'
import { filePath, serveFile } from '@/lib/storage'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 })
  const [u] = await q('select photo_file from users where id=$1', [id])
  if (!u?.photo_file) return new Response('Not found', { status: 404 })
  return serveFile(req, filePath('avatars', u.photo_file))
}
