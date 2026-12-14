import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import * as vue from 'vue'
const source = fs.readFileSync(new URL('../src/composables/useMessageThread.ts', import.meta.url), 'utf8')
const exports = {}
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports, require: id => { if (id === 'vue') return vue; throw Error(id) }, console })
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
const row = (id, conversation_id = 'a', body = id) => ({ id, conversation_id, body, sender_id: 'me', created_at: '2026-10-26T00:00:00.000Z' })
function fixture() {
  const reads = [], sends = [], channels = [], queries = [], previews = []
  const client = {
    from() {
      const query = {}; queries.push(query)
      const builder = {
        select() { return this }, eq(key, value) { query[key] = value; return this },
        order(key) { (query.orders ||= []).push(key); return this },
        or(value) { query.cursor = value; return this },
        limit() { const d = deferred(); reads.push(d); return d.promise },
        insert(value) { query.insert = value; return this },
        single() { const d = deferred(); sends.push(d); return d.promise }
      }; return builder
    },
    channel() {
      const ch = { on(_event, _filter, receive) { this.receive = receive; return this }, subscribe(status) { this.status = status; return this } }
      channels.push(ch); return ch
    },
    async removeChannel(channel) { channel.removed = true }
  }
  const thread = exports.useMessageThread(client, () => 'me', async (_id, message) => message.body, (...args) => previews.push(args))
  return { thread, reads, sends, channels, queries, previews, async open(id, rows = []) {
    const promise = thread.selectConversation(id); reads.at(-1).resolve({ data: rows, error: null }); await promise
  } }
}
test('switching chats ignores late history and realtime from the old selection', async () => {
  const f = fixture(), a = f.thread.selectConversation('a'), b = f.thread.selectConversation('b')
  f.reads[1].resolve({ data: [row('2', 'b')] }); await b
  f.reads[0].resolve({ data: [row('1', 'a')] }); await a
  await f.channels[0].receive({ new: row('3', 'a') })
  assert.equal(f.thread.messages.value.length, 1)
  assert.equal(f.thread.messages.value[0].conversation_id, 'b')
  assert.equal(f.channels[0].removed, true)
})
test('realtime received during history loading survives and is deduplicated', async () => {
  const f = fixture(), loading = f.thread.selectConversation('a')
  await f.channels[0].receive({ new: row('2') })
  f.reads[0].resolve({ data: [row('2'), row('1')] }); await loading
  assert.equal(f.thread.messages.value.map(x => x.id).join(','), '1,2')
})
test('repeat Enter sends once and does not erase a new draft', async () => {
  const f = fixture(); await f.open('a')
  f.thread.text.value = 'first message'
  const sending = f.thread.sendMessage()
  assert.equal(await f.thread.sendMessage(), false)
  assert.equal(f.sends.length, 1)
  f.thread.text.value = 'next message'
  await f.channels[0].receive({ new: row('1', 'a', 'first message') })
  f.sends[0].resolve({ data: row('1', 'a', 'first message') }); await sending
  assert.equal(f.thread.text.value, 'next message')
  assert.equal(f.thread.messages.value.length, 1)
})
test('drafts belong to conversations and old sends do not clear a new chat', async () => {
  const f = fixture(); await f.open('a'); f.thread.text.value = 'message for A'
  const sending = f.thread.sendMessage()
  await f.open('b'); f.thread.text.value = 'draft for B'
  f.sends[0].resolve({ data: row('1') }); await sending
  assert.equal(f.thread.text.value, 'draft for B')
  assert.equal(f.thread.messages.value.length, 0)
  await f.open('a'); assert.equal(f.thread.text.value, '')
  await f.open('b'); assert.equal(f.thread.text.value, 'draft for B')
})
test('failed sends retain draft and expose the server error', async () => {
  const f = fixture(); await f.open('a'); f.thread.text.value = 'please keep this'
  const sending = f.thread.sendMessage()
  f.sends[0].resolve({ error: { message: 'Permission denied' } }); assert.equal(await sending, false)
  assert.equal(f.thread.text.value, 'please keep this')
  assert.equal(f.thread.messageError.value, 'Permission denied')
  assert.equal(f.thread.sending.value, false)
})
test('pagination uses timestamp and id so messages sharing a timestamp are not skipped', async () => {
  const f = fixture(); await f.open('a', Array.from({ length: 50 }, (_, i) => row(String(i + 50).padStart(3, '0'))))
  const loading = f.thread.loadOlderMessages()
  assert.match(f.queries.at(-1).cursor, /created_at.eq.*id.lt.050/)
  assert.equal(f.queries.at(-1).orders.join(','), 'created_at,id')
  f.reads.at(-1).resolve({ data: [row('049')] }); await loading
  assert.equal(f.thread.messages.value[0].id, '049')
  assert.equal(f.thread.messages.value.length, 51)
  assert.equal(f.thread.hasMoreOlder.value, false)
})
test('a stale older-page failure cannot change the new chat state', async () => {
  const f = fixture(); await f.open('a', Array.from({ length: 50 }, (_, i) => row(String(i))))
  const older = f.thread.loadOlderMessages(), stale = f.reads.at(-1)
  await f.open('b')
  stale.resolve({ error: { message: 'old error' } }); await older
  assert.equal(f.thread.messageError.value, '')
  assert.equal(f.thread.loadingOlder.value, false)
})
test('reconnection fetches messages missed while offline', async () => {
  const f = fixture(); await f.open('a', [row('1')])
  f.channels[0].status('SUBSCRIBED')
  f.reads.at(-1).resolve({ data: [row('2'), row('1')] })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(f.thread.messages.value.map(x => x.id).join(','), '1,2')
})
test('disposed threads ignore pending loads and unsubscribe', async () => {
  const f = fixture(), loading = f.thread.selectConversation('a')
  f.thread.dispose(); f.reads[0].resolve({ data: [row('1')] }); await loading
  assert.equal(f.thread.messages.value.length, 0)
  assert.equal(f.channels[0].removed, true)
})
