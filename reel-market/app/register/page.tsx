import RegisterForm from './RegisterForm'

export default async function Register({ searchParams }: { searchParams: Promise<{ error?: string; type?: string }> }) {
  const { error, type } = await searchParams
  return <RegisterForm initialType={type ?? 'viewer'} error={error} />
}
