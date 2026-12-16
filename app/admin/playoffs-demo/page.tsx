import { redirect } from 'next/navigation'
import { getPlayoffUser } from '@/lib/playoffs/server'
import DemoClient from './DemoClient'

export const dynamic = 'force-dynamic'

// Demo per presentare la funzione: solo admin, nessun dato salvato.
export default async function PlayoffsDemoPage() {
  const user = await getPlayoffUser()
  if (!user) redirect('/login')
  if (!user.isAdmin) redirect('/dashboard')
  return <DemoClient />
}
