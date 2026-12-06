import SplitLogin from './SplitLogin'

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; msg?: string }> }) {
  const { error, msg } = await searchParams
  return <SplitLogin error={error} msg={msg} />
}
