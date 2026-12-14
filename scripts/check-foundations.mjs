import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import * as vue from 'vue'
function load(relative, dependencies = {}) {
  const source = fs.readFileSync(new URL('../' + relative, import.meta.url), 'utf8').replace(/^if \(import\.meta\.hot\).*$/m, '')
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}
  vm.runInNewContext(js, { exports, require: id => { if (id in dependencies) return dependencies[id]; throw Error('Unexpected import: ' + id) }, location: { origin: 'http://localhost:4189' }, URL, URLSearchParams, console, atob })
  return exports
}
const { advanceFrame } = load('src/lib/game-showcase/frameClock.ts')
for (const refresh of [60, 90, 120, 144]) for (const fps of [30, 60]) {
  test(`frame pacing: ${fps} fps on ${refresh} Hz`, () => {
    let previous = 0, rendered = 0
    for (let i = 1; i <= refresh * 10; i++) {
      const frame = advanceFrame(i * 1000 / refresh, previous, fps)
      if (frame) { previous = frame.time; rendered++; assert.ok(frame.delta <= .05) }
    }
    assert.ok(Math.abs(rendered - fps * 10) <= 1, 'frame budget must not collapse to a lower refresh divisor')
  })
}
test('resuming after background clamps animation delta', () => {
  assert.equal(advanceFrame(60_000, 0, 60).delta, .05)
})
function authFixture() {
  let calls = 0, listener, fail = false, signOutFail = false
  const session = { user: { id: 'test-user', email: 'test@example.invalid' } }
  const supabase = { auth: {
    getSession: async () => { calls++; await Promise.resolve(); return { data: { session }, error: fail ? new Error('offline') : null } },
    onAuthStateChange: callback => { listener = callback; return { data: { subscription: { unsubscribe() {} } } } },
    signOut: async () => ({ error: signOutFail ? new Error('network') : null })
  } }
  const module = load('src/composables/useAuth.ts', { vue, '../lib/superbase': { supabase, authConfigured: true, authConfigurationMessage: 'unavailable' } })
  return { ...module, calls: () => calls, emit: (event, value) => listener(event, value), fail: value => { fail = value }, signOutFail: value => { signOutFail = value } }
}
test('parallel callers restore one shared session and subscribe to logout', async () => {
  const f = authFixture()
  await Promise.all([f.ensureAuthInitialized(), f.ensureAuthInitialized()])
  assert.equal(f.calls(), 1)
  assert.equal(f.useAuth().user.value.id, 'test-user')
  f.emit('SIGNED_OUT', null)
  assert.equal(f.useAuth().user.value, null)
})
test('session initialization can retry after failure', async () => {
  const f = authFixture()
  f.fail(true)
  await assert.rejects(f.ensureAuthInitialized())
  assert.equal(f.useAuth().loading.value, false)
  f.fail(false)
  await f.ensureAuthInitialized()
  assert.equal(f.calls(), 2)
  assert.equal(f.useAuth().authError.value, null)
})
test('recovery events are surfaced without async work in the auth callback', async () => {
  const f = authFixture()
  await f.ensureAuthInitialized()
  f.emit('PASSWORD_RECOVERY', { user: { id: 'test-user' } })
  assert.equal(f.useAuth().recoveringPassword.value, true)
})
test('failed sign-out does not falsely clear the current user', async () => {
  const f = authFixture()
  await f.ensureAuthInitialized()
  f.signOutFail(true)
  await assert.rejects(f.useAuth().signOut())
  assert.equal(f.useAuth().user.value.id, 'test-user')
})

test('recovery is observed before the first component asks for a session', async () => {
  const f = authFixture()
  f.emit('PASSWORD_RECOVERY', { user: { id: 'test-user' } })
  assert.equal(f.useAuth().recoveringPassword.value, true)
  await f.ensureAuthInitialized()
  assert.equal(f.useAuth().recoveringPassword.value, true)
})
test('a late session snapshot cannot undo a newer logout event', async () => {
  const f = authFixture()
  const initialization = f.ensureAuthInitialized()
  f.emit('SIGNED_OUT', null)
  await initialization
  assert.equal(f.useAuth().user.value, null)
})

const { resolveGameLink } = load('src/lib/gameLink.ts')
test('local game URL is ignored in production', () => {
  assert.equal(resolveGameLink('', 'http://127.0.0.1:5174/', false).url, null)
  assert.equal(resolveGameLink('https://game.example/', 'http://127.0.0.1:5174/', false).url, 'https://game.example/')
})
test('explicit localhost production URLs are not shown as public playable builds', () => {
  for (const url of ['http://localhost:5174/', 'http://127.0.0.1:5174/', 'http://[::1]:5174/']) assert.equal(resolveGameLink(url, '', false).url, null)
})
test('development launcher selects the local build', () => {
  const link = resolveGameLink('https://game.example/', 'http://127.0.0.1:5174/', true)
  assert.equal(link.url, 'http://127.0.0.1:5174/'); assert.equal(link.local, true)
})
test('game links reject scripts, embedded credentials and malformed URLs', () => {
  for (const url of ['javascript:alert(1)', 'file:///C:/game', 'https://user:password@game.example', 'not a URL']) assert.equal(resolveGameLink(url, '', true).url, null)
})

const { isPublicSupabaseKey, authLinkError, safeAccountRedirect } = load('src/lib/authSafety.ts')
const fakeJwt = role => 'header.' + Buffer.from(JSON.stringify({role})).toString('base64url') + '.signature'
test('browser configuration rejects legacy service_role as well as secret keys', () => {
  assert.equal(isPublicSupabaseKey(fakeJwt('anon')), true)
  assert.equal(isPublicSupabaseKey('sb_publishable_test'), true)
  for (const value of [fakeJwt('service_role'), fakeJwt('authenticated'), 'sb_secret_test', 'broken', '', undefined]) assert.equal(isPublicSupabaseKey(value), false)
})
test('OAuth callback errors are shown without trusting provider descriptions', () => {
  assert.equal(authLinkError('https://eterium.space/account#access_token=fake'), '')
  assert.match(authLinkError('https://eterium.space/account#error=access_denied&error_description=malicious'), /cancelled/)
  assert.match(authLinkError('https://eterium.space/account?error_code=otp_expired'), /expired/)
  assert.equal(authLinkError('https://eterium.space/account#error=unknown&error_description=malicious').includes('malicious'), false)
})
test('post-login navigation stays within this site', () => {
  assert.equal(safeAccountRedirect('/messages?thread=123'), '/messages?thread=123')
  for(const url of ['https://example.com','//example.com','/\\example.com','/login','/reset',null,['/messages']]) assert.equal(safeAccountRedirect(url), '/account')
})
test('a late password sign-in result cannot restore a session after logout', async () => {
  let listener, resolveLogin
  const client = { auth: {
    getSession: async () => ({data:{session:null},error:null}),
    onAuthStateChange: cb => {listener=cb; return {data:{subscription:{unsubscribe(){}}}}},
    signInWithPassword: () => new Promise(resolve=>{resolveLogin=resolve})
  }}
  const module = load('src/composables/useAuth.ts', {vue,'../lib/superbase':{supabase:client,authConfigured:true,authConfigurationMessage:'unavailable'}})
  await module.ensureAuthInitialized()
  const operation=module.useAuth().signIn('test@example.invalid','not-a-real-password')
  await Promise.resolve()
  listener('SIGNED_OUT',null)
  resolveLogin({data:{session:{user:{id:'old-user'}}},error:null})
  await operation
  assert.equal(module.useAuth().user.value,null)
})
