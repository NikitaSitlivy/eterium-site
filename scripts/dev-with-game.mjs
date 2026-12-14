import { createServer } from 'vite'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const gameRoot = path.resolve(process.env.GAME_PROJECT_DIR || path.join(root, '../../eterium-game/3dGame'))
const sitePort = Number(process.env.SITE_PORT || 4189), gamePort = Number(process.env.GAME_PORT || 5174)
if (![sitePort, gamePort].every(p => Number.isInteger(p) && p > 0 && p <= 65535) || sitePort === gamePort) throw new Error('Use two distinct valid ports for SITE_PORT and GAME_PORT.')
await fs.access(path.join(gameRoot, 'package.json')).catch(() => { throw new Error('Game project not found. Set GAME_PROJECT_DIR to the 3dGame folder.') })
process.env.VITE_DEV_GAME_URL = `http://127.0.0.1:${gamePort}/`
const servers = []
let closing = false
async function close() {
  if (closing) return
  closing = true
  await Promise.allSettled(servers.map(server => server.close()))
}
try {
  const site = await createServer({ root, server: { host: '127.0.0.1', port: sitePort, strictPort: true, open: false } })
  servers.push(site)
  const game = await createServer({ root: gameRoot, server: { host: '127.0.0.1', port: gamePort, strictPort: true, open: false } })
  servers.push(game)
  await site.listen(); await game.listen()
  console.log(`Website: http://127.0.0.1:${sitePort}/`)
  console.log(`Game:    http://127.0.0.1:${gamePort}/`)
  console.log('Both servers are local to this computer. Ctrl+C stops both.')
} catch (error) {
  await close()
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void close().then(() => process.exit()) })
