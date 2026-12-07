import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import KnowledgePage from '@/pages/KnowledgePage'
import AppLayout from '@/App'

export const dynamic = 'force-dynamic'

export default async function KnowledgeRoute() {
  const user = await getSession()
  if (!user) redirect('/login')

  return <AppLayout user={user}><KnowledgePage /></AppLayout>
}
