import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import * as vue from 'vue'
import { createClient } from '@supabase/supabase-js'

const source = fs.readFileSync(new URL('../src/composables/usePlayerSearch.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})

function fixture(t) {
  const requests = []
  const timers = new Set()
  // Keep the real PostgREST query builder, replacing only the network transport.
  const supabase = createClient('https://players.invalid', 'fixture', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (url, init) => new Promise(resolve => {
        const { pathname, searchParams } = new URL(url)
        requests.push({
          pathname, params: searchParams, signal: init.signal, headers: new Headers(init.headers),
          reply(rows, total = rows.length) {
            resolve(Response.json(rows, { headers: { 'content-range': '*/' + total } }))
          },
        })
      }),
    },
  })
  const exports = {}
  vm.runInNewContext(outputText, {
    exports, AbortController,
    require: id => id === 'vue' ? vue : { supabase },
    setTimeout(fn, delay) { assert.equal(delay, 1000); timers.add(fn); return fn },
    clearTimeout(fn) { timers.delete(fn) },
  })
  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const search = scope.run(() => exports.usePlayerSearch(vue.ref('me')))
  const flush = () => new Promise(resolve => setImmediate(resolve))
  return {
    ...search, requests, timers, scope, flush,
    async type(value) { search.q.value = value; await vue.nextTick() },
    async fire() {
      assert.equal(timers.size, 1)
      const [callback] = timers
      timers.clear()
      callback()
      await flush()
    },
  }
}

test('empty searches never load the directory and each keystroke resets the one-second timer', async t => {
  const f = fixture(t)
  await f.type('   ')
  assert.equal(f.timers.size, 0)
  await f.type('a')
  await f.type('  a_b  ')
  assert.equal(f.requests.length, 0)
  await f.fire()
  assert.equal(f.requests.length, 1)
  const [first] = f.requests
  assert.equal(first.params.get('username'), 'ilike.%a\\_b%')
  assert.equal(first.headers.get('prefer'), 'count=exact')
  assert.equal(first.params.get('order'), 'created_at.desc,id.asc')
  assert.equal(first.params.get('offset'), '0')
  assert.equal(first.params.get('limit'), '20')
  first.reply([])
  await f.flush()
  assert.equal(f.requests.length, 1)
  assert.equal(f.status.value, 'ready')
  await f.type('another')
  await f.type('')
  assert.equal(f.timers.size, 0)
  assert.equal(f.status.value, 'idle')
})

test('20 results fit one page, 21 need two, and a changed query resets the page', async t => {
  const f = fixture(t)
  for (const total of [20, 21]) {
    await f.type('p' + total)
    await f.fire()
    f.requests.at(-1).reply(Array.from({ length: 20 }, (_, i) => ({ id: String(i) })), total)
    await f.flush()
    const friends = f.requests.at(-1)
    assert.equal(friends.pathname, '/rest/v1/friendships')
    friends.reply([])
    await f.flush()
    assert.equal(f.totalPages.value, total === 20 ? 1 : 2)
    assert.equal(f.items.value.length, 20)
  }
  const next = f.loadPage(2)
  await f.flush()
  const second = f.requests.at(-1)
  assert.equal(second.params.get('offset'), '20')
  assert.equal(second.params.get('limit'), '20')
  assert.equal(second.params.get('username'), 'ilike.%p21%')
  second.reply([{ id: 'last' }], 21)
  await f.flush()
  const friends = f.requests.at(-1)
  assert.equal(friends.params.get('requester'), 'in.(me,last)')
  friends.reply([{ requester: 'last', addressee: 'me', status: 'accepted' }])
  await next
  assert.equal(f.items.value.length, 1)
  assert.equal(f.relations.value.last, 'friends')
  await f.type('new')
  assert.equal(f.page.value, 1)
  assert.equal(f.total.value, 0)
  assert.equal(f.items.value.length, 0)
})

test('late responses cannot restore old profiles or friendship states', async t => {
  const f = fixture(t)
  await f.type('old')
  await f.fire()
  const [old] = f.requests
  await f.type('new')
  assert.equal(old.signal.aborted, true)
  old.reply([{ id: 'stale' }])
  await f.flush()
  assert.equal(f.requests.length, 1)
  await f.fire()
  f.requests.at(-1).reply([{ id: 'new' }])
  await f.flush()
  const friends = f.requests.at(-1)
  await f.type('')
  assert.equal(friends.signal.aborted, true)
  friends.reply([{ requester: 'me', addressee: 'new', status: 'pending' }])
  await f.flush()
  assert.equal(f.status.value, 'idle')
  assert.equal(f.items.value.length, 0)
  assert.equal(f.relations.value.new, undefined)
  await f.type('abandoned')
  f.scope.stop()
  assert.equal(f.timers.size, 0)
})
