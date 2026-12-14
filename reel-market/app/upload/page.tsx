import { q } from '@/lib/db'
import { requireRole } from '@/lib/auth'
import { createVideo } from '@/lib/actions'

export default async function Upload({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireRole('creator')
  const { error } = await searchParams
  const cats = await q('select * from categories order by name')
  const defType = ['content_creator', 'music_video', 'movies', 'documentaries'].includes(me.creator_type ?? '')
    ? me.creator_type!
    : me.creator_type === 'movie' ? 'movies' : 'content_creator'

  return (
    <form action={createVideo} className="card" style={{ maxWidth: 560 }}>
      <h2>Upload Pay-Per-View Video</h2>
      <small>Viewers pay to watch and download your video. New videos are reviewed by an admin before going public.</small>
      {error && <p className="err">{error}</p>}
      <input name="title" placeholder="Video title" required />
      <textarea name="description" placeholder="Description" />
      <label>Video format / section</label>
      <select name="content_type" defaultValue={defType}>
        <option value="content_creator">Content Creator (TikTok short · 3s free preview)</option>
        <option value="movies">Movie (Netflix layout · 10s free preview)</option>
        <option value="documentaries">Documentary (Netflix layout · 10s free preview)</option>
        <option value="music_video">Music Video (YouTube layout · 10s free preview)</option>
      </select>
      <label>Category</label>
      <select name="category">{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <label>Full video file (protected until paid)</label><input name="video" type="file" accept="video/*" required />
      <label>Preview clip (optional — otherwise first 3s/10s plays)</label><input name="preview" type="file" accept="video/*" />
      <label>Thumbnail cover image</label><input name="thumbnail" type="file" accept="image/*" />
      <input name="duration_seconds" type="number" min="0" placeholder="Video duration in seconds (optional, e.g. 180)" />
      <input name="price" type="number" step="0.01" min="0" placeholder="Selling price in Leones (Le)" required />
      <input name="cost" type="number" step="0.01" min="0" placeholder="Production cost in Leones (private, optional)" />
      <input name="tags" placeholder="Tags, comma separated" />
      <select name="visibility"><option value="pending">Submit for admin approval</option><option value="draft">Save as draft</option></select>
      <button style={{ marginTop: 8 }}>Upload video</button>
    </form>
  )
}
