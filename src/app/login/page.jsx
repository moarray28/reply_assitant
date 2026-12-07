import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import Login from '@/pages/Login'

export const dynamic = 'force-dynamic'

export default async function LoginPage() {
  const user = await getSession()
  if (user) redirect('/')
  return <Login />
}
