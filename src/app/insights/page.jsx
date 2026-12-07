import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import AppLayout from '@/App'
import InsightsPage from '@/pages/InsightsPage'

export const dynamic = 'force-dynamic'

export default async function InsightsRoute() {
  const user = await getSession()
  if (!user) redirect('/login')
  return <AppLayout user={user}><InsightsPage /></AppLayout>
}
