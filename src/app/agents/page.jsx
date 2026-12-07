import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import AgentsPage from '@/pages/AgentsPage'
import AppLayout from '@/App'

export const dynamic = 'force-dynamic'

export default async function AgentsRoute() {
  const user = await getSession()
  if (!user) redirect('/login')
  if (user.role !== 'admin') redirect('/')
  return <AppLayout user={user}><AgentsPage currentUserId={user.id} /></AppLayout>
}
