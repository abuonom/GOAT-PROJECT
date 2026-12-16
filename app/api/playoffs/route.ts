import { NextResponse } from 'next/server'
import { getPlayoffUser, loadSnapshot } from '@/lib/playoffs/server'

export const dynamic = 'force-dynamic'

// GET /api/playoffs — turni e serie visibili a chi chiede (il GM solo le sue, l'admin tutte).
// Le ore dell'altro GM non escono mai: solo gli orari in comune dei giorni confermati da entrambi.
export async function GET() {
  const user = await getPlayoffUser()
  if (!user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })

  const snapshot = await loadSnapshot(user)
  if (!snapshot) return NextResponse.json({ error: 'Nessuna stagione attiva' }, { status: 404 })

  return NextResponse.json(snapshot, { headers: { 'Cache-Control': 'no-store' } })
}
