import { redirect } from 'next/navigation'
import { getPlayoffUser } from '@/lib/playoffs/server'
import PlayoffsClient from './PlayoffsClient'

export const dynamic = 'force-dynamic'

export default async function PlayoffsPage() {
  const user = await getPlayoffUser()
  if (!user) redirect('/login')
  return <PlayoffsClient isAdmin={user.isAdmin} />
}
