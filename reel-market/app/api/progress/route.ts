import { NextRequest, NextResponse } from 'next/server'
import { q } from '@/lib/db'
import { currentUser } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const me = await currentUser()
  if (!me) return NextResponse.json({ ok: false }, { status: 401 })
  const { videoId, seconds, duration } = await req.json() as { videoId?: string; seconds?: number; duration?: number }
  if (!videoId || !/^[0-9a-f-]{36}$/.test(videoId)) return NextResponse.json({ ok: false }, { status: 400 })
  const sec = Math.max(0, Math.floor(Number(seconds) || 0))
  const dur = Math.max(0, Math.floor(Number(duration) || 0))
  await q(
    `insert into watch_progress(user_id, video_id, seconds, duration, updated_at)
     values ($1,$2,$3,$4,now())
     on conflict (user_id, video_id) do update set seconds=$3, duration=greatest(watch_progress.duration, $4), updated_at=now()`,
    [me.id, videoId, sec, dur]
  )
  return NextResponse.json({ ok: true })
}
