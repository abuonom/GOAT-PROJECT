// Legge dall'API di Vercel gli ultimi deploy e, per quelli falliti, gli errori di build.
// Uso: npm run vercel:logs            → ultimi 5 deploy, log del più recente fallito
//      npm run vercel:logs -- <id>    → log di un deploy preciso (id o URL)
// Variabili (in .env.local, mai nel repo): VERCEL_TOKEN, VERCEL_PROJECT (nome o id), VERCEL_TEAM_ID (opzionale)
import { readFileSync } from 'node:fs'

function loadEnv() {
  try {
    for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
    }
  } catch { /* nessun .env.local: si usano le variabili d'ambiente */ }
}
loadEnv()

const { VERCEL_TOKEN, VERCEL_PROJECT, VERCEL_TEAM_ID } = process.env
if (!VERCEL_TOKEN || !VERCEL_PROJECT) {
  console.error('Mancano VERCEL_TOKEN e/o VERCEL_PROJECT in .env.local.')
  console.error('Token: vercel.com → Account Settings → Tokens. Project: nome del progetto su Vercel.')
  process.exit(2)
}

async function api(path, params = {}) {
  const url = new URL(`https://api.vercel.com${path}`)
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v))
  if (VERCEL_TEAM_ID) url.searchParams.set('teamId', VERCEL_TEAM_ID)
  const res = await fetch(url, { headers: { Authorization: `Bearer ${VERCEL_TOKEN}` } })
  if (!res.ok) throw new Error(`Vercel API ${res.status}: ${(await res.text()).slice(0, 300)}`)
  return res.json()
}

function describe(d) {
  const when = new Date(d.created ?? d.createdAt).toISOString().replace('T', ' ').slice(0, 16)
  const meta = d.meta ?? {}
  return `${d.state ?? d.readyState}  ${when}  ${d.target ?? 'preview'}  ${meta.githubCommitRef ?? ''}  ${(meta.githubCommitMessage ?? '').split('\n')[0].slice(0, 70)}  [${d.uid ?? d.id}]`
}

async function printErrors(id) {
  const events = await api(`/v3/deployments/${id}/events`, { builds: 1, direction: 'backward', limit: 300 })
  const lines = (Array.isArray(events) ? events : [])
    .map(e => e.text ?? e.payload?.text ?? '')
    .filter(Boolean)
    .reverse()
  const start = Math.max(0, lines.findIndex(l => /error|failed|exited with/i.test(l)) - 5)
  console.log(`\n--- log del deploy ${id} (da prima dell'errore) ---`)
  console.log(lines.slice(start, start + 60).join('\n') || '(nessun log disponibile)')
}

const arg = process.argv[2]
if (arg) {
  await printErrors(arg.replace(/^https?:\/\//, '').replace(/\/.*/, ''))
} else {
  const { deployments } = await api('/v6/deployments', { projectId: VERCEL_PROJECT, limit: 5 })
  if (!deployments?.length) { console.log('Nessun deploy trovato.'); process.exit(0) }
  deployments.forEach(d => console.log(describe(d)))
  const failed = deployments.find(d => (d.state ?? d.readyState) === 'ERROR')
  if (failed) await printErrors(failed.uid ?? failed.id)
  else console.log('\nNessun deploy fallito tra gli ultimi 5.')
}
