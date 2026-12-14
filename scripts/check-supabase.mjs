import fs from 'node:fs/promises'
const text = await fs.readFile('.env.local', 'utf8')
const env = Object.fromEntries(text.split(/\r?\n/).filter(line => line.includes('=')).map(line => { const i = line.indexOf('='); return [line.slice(0,i), line.slice(i+1)] }))
const url = env.VITE_SUPABASE_URL, key = env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) throw Error('Missing public configuration')
try {
  const response = await fetch(url + '/auth/v1/settings', { headers: { apikey: key }, signal: AbortSignal.timeout(15000) })
  const data = response.ok ? await response.json() : null
  const result = { status: response.status, authReachable: response.ok, emailProvider: data?.external?.email, googleProvider: data?.external?.google }
  console.log(JSON.stringify(result))
  if (!response.ok) process.exitCode = 1
} catch (error) { console.error('Supabase connection failed: ' + error.message); process.exitCode = 1 }
