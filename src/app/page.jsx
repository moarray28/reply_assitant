import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import ConversationPage from '@/pages/ConversationPage'
import LandingPage from '@/pages/LandingPage'
import AppLayout from '@/App'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const user = await getSession()
  if (!user) return <LandingPage />

  return <AppLayout user={user}><ConversationPage user={user} /></AppLayout>
}
