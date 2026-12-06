import { q } from '@/lib/db'
import { requireRole } from '@/lib/auth'
import { createVideo } from '@/lib/actions'

export default async function Upload({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireRole('creator')
  const { error } = await searchParams
  const cats = await q('select * from categories order by name')
  return (
    <form action={createVideo} className="card" style={{ maxWidth: 560 }}>
      <h2>Upload video</h2>
      <small>New videos are reviewed by an admin before they appear publicly.</small>
      {error && <p className="err">{error}</p>}
      <input name="title" placeholder="Video title" required />
      <textarea name="description" placeholder="Description" />
      <select name="category">{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <label>Video file</label><input name="video" type="file" accept="video/*" required />
      <label>Free preview clip (optional)</label><input name="preview" type="file" accept="video/*" />
      <label>Thumbnail</label><input name="thumbnail" type="file" accept="image/*" />
      <input name="price" type="number" step="0.01" min="0" placeholder="Selling price (Leones, Le)" required />
      <input name="cost" type="number" step="0.01" min="0" placeholder="Production cost in Leones (private, optional)" />
      <input name="tags" placeholder="Tags, comma separated" />
      <select name="visibility"><option value="pending">Submit for admin approval</option><option value="draft">Save as draft</option></select>
      <label><input type="checkbox" name="allow_download" style={{ width: 'auto' }} /> Allow buyers to download after paying</label><br />
      <button>Upload</button>
    </form>
  )
}
