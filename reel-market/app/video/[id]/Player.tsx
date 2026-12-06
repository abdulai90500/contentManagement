'use client'

// Streaming-only player: no download button, no right-click menu, no picture-in-picture.
// (Browsers can never be made 100% un-recordable; the server also refuses direct access, see /api/file.)
export default function Player({ src }: { src: string }) {
  return (
    <div className="pw" onContextMenu={e => e.preventDefault()}>
      <video
        src={src}
        controls
        playsInline
        preload="metadata"
        controlsList="nodownload noremoteplayback noplaybackrate"
        disablePictureInPicture
        disableRemotePlayback
        onContextMenu={e => e.preventDefault()}
      />
    </div>
  )
}
