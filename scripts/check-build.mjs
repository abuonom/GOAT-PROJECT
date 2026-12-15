// Riproduce il build di Vercel in locale PRIMA del push: typecheck, test e `next build`
// senza chiavi segrete (come un ambiente pulito), così si vedono subito gli errori di prerender.
import { spawnSync } from 'node:child_process'

const env = { ...process.env }
for (const k of Object.keys(env)) if (/SERVICE_ROLE|SECRET|PASSWORD/i.test(k)) delete env[k]
env.CHECK_BUILD = '1'
env.NEXT_PUBLIC_SUPABASE_URL = 'https://placeholder.supabase.co'
env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'placeholder'

const steps = [
  ['typecheck', 'npx', ['tsc', '--noEmit']],
  ['test', 'npx', ['vitest', 'run']],
  ['build', 'npx', ['next', 'build']],
]
for (const [name, cmd, args] of steps) {
  console.log(`\n▶ ${name}`)
  const r = spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' })
  if (r.status !== 0) {
    console.error(`\n✖ ${name} fallito`)
    process.exit(r.status ?? 1)
  }
}
console.log('\n✔ typecheck, test e build ok (senza chiavi segrete)')
