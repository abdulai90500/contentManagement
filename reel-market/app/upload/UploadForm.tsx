'use client'
import { useState } from 'react'
import { createVideo } from '@/lib/actions'

// 1.5 MB chunks (~2 MB multipart) stay safely under Vercel's 4.5 MB request limit.
const CHUNK_BYTES = Math.floor(1.5 * 1024 * 1024)

async function uploadToNeon(
  bucket: 'videos' | 'previews' | 'thumbnails',
  file: File,
  onProgress: (pct: number) => void
): Promise<string> {
  const chunkCount = Math.max(1, Math.ceil(file.size / CHUNK_BYTES))
  const initRes = await fetch('/api/upload/chunk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'init',
      bucket,
      fileName: file.name,
      mimeType: file.type,
      totalBytes: file.size,
      chunkCount,
    }),
  })
  const initData = await initRes.json()
  if (!initRes.ok) throw new Error(initData.error || 'Could not start upload')

  const name = initData.name as string
  for (let idx = 0; idx < chunkCount; idx++) {
    const start = idx * CHUNK_BYTES
    const slice = file.slice(start, Math.min(file.size, start + CHUNK_BYTES))
    let done = false
    let lastErr = 'Chunk upload failed'
    for (let attempt = 0; attempt < 3 && !done; attempt++) {
      const fd = new FormData()
      fd.append('name', name)
      fd.append('idx', String(idx))
      fd.append('byteOffset', String(start))
      fd.append('chunk', slice, file.name)
      const res = await fetch('/api/upload/chunk', { method: 'POST', body: fd })
      if (res.ok) {
        done = true
      } else {
        const d = await res.json().catch(() => ({}))
        lastErr = d.error || `Upload error (${res.status})`
        await new Promise(r => setTimeout(r, 700 * (attempt + 1)))
      }
    }
    if (!done) throw new Error(lastErr)
    onProgress(Math.round(((idx + 1) / chunkCount) * 100))
  }
  return name
}

function detectDuration(file: File): Promise<number> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => {
      const dur = Number.isFinite(v.duration) ? Math.round(v.duration) : 0
      URL.revokeObjectURL(url)
      resolve(dur)
    }
    v.onerror = () => { URL.revokeObjectURL(url); resolve(0) }
    v.src = url
  })
}

export default function UploadForm({
  cats,
  defType,
  initialError,
}: {
  cats: { id: number; name: string }[]
  defType: string
  initialError?: string
}) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [pct, setPct] = useState(0)
  const [err, setErr] = useState(initialError || '')

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    setErr('')
    const form = e.currentTarget
    const raw = new FormData(form)
    const videoFile = raw.get('video')
    if (!(videoFile instanceof File) || videoFile.size === 0) {
      setErr('Please choose a video file.')
      return
    }
    const previewFile = raw.get('preview')
    const thumbFile = raw.get('thumbnail')

    setBusy(true)
    setPct(0)
    try {
      let dur = Number(raw.get('duration_seconds')) || 0
      if (!dur) dur = await detectDuration(videoFile)

      setStatus('Uploading video to Neon database...')
      const videoName = await uploadToNeon('videos', videoFile, p => setPct(p))

      let previewName = ''
      if (previewFile instanceof File && previewFile.size > 0) {
        setStatus('Uploading preview clip...')
        setPct(0)
        previewName = await uploadToNeon('previews', previewFile, p => setPct(p))
      }

      let thumbName = ''
      if (thumbFile instanceof File && thumbFile.size > 0) {
        setStatus('Uploading thumbnail...')
        setPct(0)
        thumbName = await uploadToNeon('thumbnails', thumbFile, p => setPct(p))
      }

      setStatus('Saving video details...')
      setPct(100)
      const meta = new FormData()
      for (const k of ['title', 'description', 'content_type', 'category', 'price', 'cost', 'tags', 'visibility']) {
        meta.set(k, String(raw.get(k) ?? ''))
      }
      meta.set('duration_seconds', String(dur))
      meta.set('video_file_name', videoName)
      if (previewName) meta.set('preview_file_name', previewName)
      if (thumbName) meta.set('thumbnail_file_name', thumbName)

      await createVideo(meta)
    } catch (ex) {
      const digest = ex && typeof ex === 'object' && 'digest' in ex ? String((ex as { digest?: unknown }).digest ?? '') : ''
      const msg = ex instanceof Error ? ex.message : String(ex)
      if (!digest.startsWith('NEXT_REDIRECT') && !msg.includes('NEXT_REDIRECT')) {
        setErr(msg)
        setBusy(false)
        setStatus('')
      }
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card" style={{ maxWidth: 560 }}>
      <h2>Upload Pay-Per-View Video</h2>
      <small>Videos upload directly to Neon online database in chunks. New videos are reviewed by an admin before going public.</small>
      {err && <p className="err">{err}</p>}
      <input name="title" placeholder="Video title" required disabled={busy} />
      <textarea name="description" placeholder="Description" disabled={busy} />
      <label>Video format / section</label>
      <select name="content_type" defaultValue={defType} disabled={busy}>
        <option value="content_creator">Content Creator (TikTok short · 3s free preview)</option>
        <option value="movies">Movie (Netflix layout · 10s free preview)</option>
        <option value="documentaries">Documentary (Netflix layout · 10s free preview)</option>
        <option value="music_video">Music Video (YouTube layout · 10s free preview)</option>
      </select>
      <label>Category</label>
      <select name="category" disabled={busy}>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <label>Full video file (protected until paid)</label>
      <input name="video" type="file" accept="video/*" required disabled={busy} />
      <label>Preview clip (optional — otherwise first 3s/10s plays)</label>
      <input name="preview" type="file" accept="video/*" disabled={busy} />
      <label>Thumbnail cover image</label>
      <input name="thumbnail" type="file" accept="image/*" disabled={busy} />
      <input name="duration_seconds" type="number" min="0" placeholder="Duration in seconds (auto-detected if empty)" disabled={busy} />
      <input name="price" type="number" step="0.01" min="0" placeholder="Selling price in Leones (Le)" required disabled={busy} />
      <input name="cost" type="number" step="0.01" min="0" placeholder="Production cost in Leones (private, optional)" disabled={busy} />
      <input name="tags" placeholder="Tags, comma separated" disabled={busy} />
      <select name="visibility" disabled={busy}>
        <option value="pending">Submit for admin approval</option>
        <option value="draft">Save as draft</option>
      </select>

      {busy && (
        <div style={{ margin: '10px 0' }}>
          <small>{status} ({pct}%)</small>
          <div className="prog-track" style={{ marginTop: 6 }}>
            <div className="prog-fill" style={{ width: `${pct}%`, transition: 'width .2s ease' }} />
          </div>
        </div>
      )}

      <button style={{ marginTop: 8, width: '100%' }} disabled={busy}>
        {busy ? `Uploading... ${pct}%` : 'Upload video'}
      </button>
    </form>
  )
}
