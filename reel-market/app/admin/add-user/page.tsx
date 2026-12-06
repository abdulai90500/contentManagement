import { adminAddUser } from '@/lib/actions'
import { requireRole } from '@/lib/auth'
import AddUserFields from './AddUserFields'

export default async function AddUser({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireRole('admin')
  const { error } = await searchParams
  return (<form action={adminAddUser} className="card" style={{ maxWidth: 440, margin: 'auto' }}>
    <h2>Add user</h2>{error && <p className="err">{error}</p>}
    <AddUserFields />
    <button>Create user</button> <a href="/admin">Cancel</a>
  </form>)
}
