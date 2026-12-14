'use client'
import { useEffect, useRef, useState } from 'react'

// Protected streaming-only player:
// - No download button in player, no right-click menu, no picture-in-picture
// - Enforces 3s preview for Content Creator shorts or 10s preview for Movies/Docs/Music Videos
// - Auto-resumes and saves watch progress for purchased videos
export default function Player({
  src,
  videoId,
  previewLimitSeconds,
  startSeconds = 0,
  watermark,
  priceLabel,
}: {
  src: string
  videoId: string
  previewLimitSeconds?: number
  startSeconds?: number
  watermark?: string
  priceLabel?: string
}) {
  const ref = useRef<HTMLVideoElement | null>(null)
  const lastSaved = useRef(0)
  const [previewEnded, setPreviewEnded] = useState(false)

  useEffect(() => {
    const v = ref.current
    if (!v || !startSeconds || previewLimitSeconds) return
    const onMeta = () => {
      if (startSeconds > 2 && startSeconds < (v.duration || Infinity) - 3) v.currentTime = startSeconds
    }
    v.addEventListener('loadedmetadata', onMeta)
    return () => v.removeEventListener('loadedmetadata', onMeta)
  }, [startSeconds, previewLimitSeconds])

  const saveProgress = (force = false) => {
    const v = ref.current
    if (!v || previewLimitSeconds) return
    const now = Date.now()
    if (!force && now - lastSaved.current < 8000) return
    lastSaved.current = now
    fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId, seconds: Math.floor(v.currentTime), duration: Math.floor(v.duration || 0) }),
    }).catch(() => {})
  }

  const onTimeUpdate = () => {
    const v = ref.current
    if (!v) return
    if (previewLimitSeconds && v.currentTime >= previewLimitSeconds) {
      v.pause()
      v.currentTime = previewLimitSeconds
      setPreviewEnded(true)
      return
    }
    saveProgress(false)
  }

  return (
    <div className="pw" onContextMenu={e => e.preventDefault()}>
      <video
        ref={ref}
        src={src}
        controls={!previewEnded}
        playsInline
        preload="metadata"
        controlsList="nodownload noremoteplayback noplaybackrate"
        disablePictureInPicture
        disableRemotePlayback
        onContextMenu={e => e.preventDefault()}
        onTimeUpdate={onTimeUpdate}
        onPause={() => saveProgress(true)}
        onEnded={() => saveProgress(true)}
      />
      {watermark && !previewLimitSeconds && <span className="wm">{watermark}</span>}
      {previewLimitSeconds && !previewEnded && <span className="preview-badge">{previewLimitSeconds}s Free Preview</span>}
      {previewEnded && (
        <div className="preview-lock">
          <div>
            <b>🔒 {previewLimitSeconds}-Second Preview Ended</b>
            <p style={{ margin: '6px 0 12px', fontSize: 14, color: '#ccc' }}>
              Pay{priceLabel ? ` ${priceLabel}` : ''} to unlock full viewing &amp; download.
            </p>
            <button
              type="button"
              className="s"
              onClick={() => {
                if (ref.current) {
                  ref.current.currentTime = 0
                  setPreviewEnded(false)
                  ref.current.play().catch(() => {})
                }
              }}
            >
              ↻ Replay {previewLimitSeconds}s preview
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
