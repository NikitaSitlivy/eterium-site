<!-- pages/Messages.vue -->
<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '../lib/superbase'
import { useAuth } from '../composables/useAuth'
import { useMessageThread } from '../composables/useMessageThread'

type Conversation = {
  id: string | null
  other_user_id: string
  other_username: string | null
  other_avatar_url: string | null
  last_message?: string | null
  last_time?: string | null
  source: 'conversation' | 'friend'
}


const route = useRoute()
const { user } = useAuth()
const myId = computed(() => user.value?.id ?? null)

const loading = ref(true)
const conversations = ref<Conversation[]>([])
const err = ref<string | null>(null)
const pendingDirect = ref(false)
const mobileThreadOpen = ref(false)
const messageViewport = ref<HTMLElement | null>(null)
const thread = useMessageThread(supabase, () => myId.value, decryptText, updateConversationPreview, () => {
  if (isNearBottom()) void scrollToBottom()
})
const { currentConvId, messages, text, sending, loadingMessages, loadingOlder, hasMoreOlder, messageError, connectionStatus } = thread
function isNearBottom() {
  const el = messageViewport.value
  return !el || el.scrollHeight - (el.scrollTop + el.clientHeight) < 96
}
async function scrollToBottom() {
  await nextTick()
  const el = messageViewport.value
  if (el) el.scrollTop = el.scrollHeight
}
async function selectThread(id: string) {
  mobileThreadOpen.value = true
  await thread.selectConversation(id)
  if (currentConvId.value === id) await scrollToBottom()
}
async function loadOlderMessages() {
  const el = messageViewport.value, id = currentConvId.value
  const height = el?.scrollHeight ?? 0, top = el?.scrollTop ?? 0
  if (await thread.loadOlderMessages()) {
    await nextTick()
    if (el && currentConvId.value === id) el.scrollTop = top + el.scrollHeight - height
  }
}
async function sendMessage() {
  const id = currentConvId.value
  if (await thread.sendMessage() && currentConvId.value === id) await scrollToBottom()
}
async function openConversation(conversation: Conversation) {
  if (pendingDirect.value) return
  pendingDirect.value = true; err.value = null
  try {
    const id = conversation.id || await startDirectWith(conversation.other_user_id)
    if (id) await selectThread(id)
  } catch (error) {
    err.value = error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Unable to open this conversation. Please retry.'
  } finally { pendingDirect.value = false }
}

const LS_PREFIX = 'eterium_conv_key_'

async function ensureConvKey(convId: string): Promise<CryptoKey> {
  const stored = localStorage.getItem(LS_PREFIX + convId)
  if (!stored) throw new Error('The legacy message key is not available on this device.')
  const raw = Uint8Array.from(atob(stored), c => c.charCodeAt(0))
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['decrypt'])
}

function b64ToBuf(b64: string): ArrayBuffer {
  const bin = atob(b64)
  const len = bin.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

async function decryptText(convId: string, row: { body: string | null }): Promise<string> {
  const body = row.body || ''
  if (!body.startsWith('et1:')) return body
  try {
    const [, ivB64, cB64] = body.split(':')
    const iv = new Uint8Array(b64ToBuf(ivB64))
    const cipher = b64ToBuf(cB64)
    const key = await ensureConvKey(convId)
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher)
    return new TextDecoder().decode(plainBuf)
  } catch {
    return '[Legacy message unavailable on this device]'
  }
}

async function loadConversationsOnly(): Promise<Conversation[]> {
  if (!myId.value) return []

  const { data: memberRows, error: mErr } = await supabase
    .from('conversation_members')
    .select('conversation_id')
    .eq('user_id', myId.value)
  if (mErr) throw mErr

  const convIds = (memberRows ?? []).map(r => r.conversation_id)
  if (convIds.length === 0) return []

  const { data: allMembers, error: allErr } = await supabase
    .from('conversation_members')
    .select('conversation_id, user_id')
    .in('conversation_id', convIds)
  if (allErr) throw allErr

  const otherIds = new Set<string>()
  for (const m of allMembers ?? []) {
    if (m.user_id !== myId.value) otherIds.add(m.user_id)
  }

  const { data: profs } = await supabase
    .from('profiles')
    .select('id, username, avatar_url')
    .in('id', Array.from(otherIds).length ? Array.from(otherIds) : ['00000000-0000-0000-0000-000000000000'])

  const profMap = new Map<string, { username: string | null; avatar_url: string | null }>()
  ;(profs ?? []).forEach(p => {
    let av = p.avatar_url as string | null
    if (av && !/^https?:\/\//i.test(av)) {
      const { data } = supabase.storage.from('avatars').getPublicUrl(av)
      av = data.publicUrl || null
    }
    profMap.set(p.id, { username: p.username, avatar_url: av })
  })

  const { data: lastMsgs } = await supabase
    .from('messages')
    .select('conversation_id, body, created_at')
    .in('conversation_id', convIds)
    .order('created_at', { ascending: false })
    .limit(200)

  const lastByConv = new Map<string, { body: string | null; created_at: string }>()
  for (const m of lastMsgs ?? []) {
    if (!lastByConv.has(m.conversation_id)) {
      lastByConv.set(m.conversation_id, { body: m.body, created_at: m.created_at })
    }
  }

  const list: Conversation[] = []
  for (const cid of convIds) {
    const membersOfConv = (allMembers ?? []).filter(m => m.conversation_id === cid)
    const other = membersOfConv.find(m => m.user_id !== myId.value)
    if (!other) continue

    const prof = profMap.get(other.user_id)
    const last = lastByConv.get(cid)
    let preview = last?.body ?? null
    if (preview) preview = await decryptText(cid, { body: preview })

    list.push({
      id: cid,
      other_user_id: other.user_id,
      other_username: prof?.username ?? null,
      other_avatar_url: prof?.avatar_url ?? null,
      last_message: preview,
      last_time: last?.created_at ?? null,
      source: 'conversation'
    })
  }

  list.sort((a, b) => {
    const ta = a.last_time ? new Date(a.last_time).getTime() : 0
    const tb = b.last_time ? new Date(b.last_time).getTime() : 0
    return tb - ta
  })

  return list
}

async function loadFriendsOnly(): Promise<Conversation[]> {
  if (!myId.value) return []

  const { data, error } = await supabase
    .from('friendships')
    .select('requester, addressee, status')
    .or(`requester.eq.${myId.value},addressee.eq.${myId.value}`)
  if (error) return []

  const accepted: string[] = []
  for (const row of data ?? []) {
    if (row.status === 'accepted') {
      accepted.push(row.requester === myId.value ? row.addressee : row.requester)
    }
  }
  if (accepted.length === 0) return []

  const { data: profs } = await supabase
    .from('profiles')
    .select('id, username, avatar_url')
    .in('id', accepted)

  return (profs ?? []).map(p => {
    let av = p.avatar_url as string | null
    if (av && !/^https?:\/\//i.test(av)) {
      const { data } = supabase.storage.from('avatars').getPublicUrl(av)
      av = data.publicUrl || null
    }
    return {
      id: null,
      other_user_id: p.id,
      other_username: p.username ?? null,
      other_avatar_url: av ?? null,
      source: 'friend'
    }
  })
}

async function loadAllLeft(autoSelect = true) {
  if (!myId.value) return
  loading.value = true
  err.value = null
  try {
    const [convList, friendList] = await Promise.all([loadConversationsOnly(), loadFriendsOnly()])
    const convUserIds = new Set(convList.map(c => c.other_user_id))
    const onlyNewFriends = friendList.filter(f => !convUserIds.has(f.other_user_id))
    conversations.value = [...convList, ...onlyNewFriends]

    if (autoSelect && !route.query.to && !currentConvId.value && convList[0]?.id && matchMedia('(min-width: 768px)').matches) {
      await selectThread(convList[0].id)
    }
  } catch (e: any) {
    err.value = e?.message ?? 'Failed to load messages'
  } finally {
    loading.value = false
  }
}

function updateConversationPreview(convId: string, body: string | null, createdAt: string) {
  const conversation = conversations.value.find(c => c.id === convId)
  if (!conversation) return
  if (conversation.last_time && conversation.last_time > createdAt) return
  conversation.last_message = body
  conversation.last_time = createdAt
  conversations.value = [...conversations.value].sort((a,b) => (b.last_time || '').localeCompare(a.last_time || ''))
}

async function startDirectWith(targetUserId: string): Promise<string | null> {
  const ownerId = myId.value
  if (!ownerId || !targetUserId || targetUserId === ownerId) return null
  const { data, error } = await supabase.rpc('get_or_create_direct_conversation', { other_user_id: targetUserId })
  if (error) throw error
  if (myId.value !== ownerId) return null
  if (typeof data !== 'string' || !data) throw new Error('The conversation could not be created.')
  await loadAllLeft(false)
  return data
}

onMounted(async () => {
  await loadAllLeft()
  const to = typeof route.query.to === 'string' ? route.query.to : null
  if (to && myId.value) await openConversation({ id: null, other_user_id: to, other_username: null, other_avatar_url: null, source: 'friend' })
})
watch(() => route.query.to, async to => {
  if (typeof to === 'string' && myId.value) await openConversation({ id: null, other_user_id: to, other_username: null, other_avatar_url: null, source: 'friend' })
})
onBeforeUnmount(thread.dispose)
</script>

<template>
  <main id="main-content" class="eter-page messages-page">
    <div class="eter-frame">
    <section class="eter-section messages-shell">
    <div class="messages-layout" :class="{ 'is-thread-open': mobileThreadOpen }">
      <aside class="conversation-sidebar eter-panel p-3 flex flex-col">
        <div class="flex items-center justify-between mb-3">
          <h1 class="text-lg font-semibold">Messages</h1>
          <span class="text-xs text-white/40">{{ conversations.length }} chat{{ conversations.length===1?'':'s' }}</span>
        </div>

        <p v-if="err" class="chat-error" role="alert">{{ err }} <button @click="loadAllLeft()">Retry</button></p>
        <div v-if="loading" class="text-sm text-white/40">Loading...</div>
        <div v-else-if="conversations.length === 0" class="text-sm text-white/40">
          No conversations yet.
        </div>
        <div v-else class="flex-1 overflow-y-auto space-y-2">
          <button
            v-for="c in conversations"
            :key="c.source + '-' + c.other_user_id + '-' + (c.id || 'new')"
            class="conv-item"
            :class="{ active: c.id && c.id === currentConvId }"
            :disabled="pendingDirect"
            @click="openConversation(c)"
          >
            <div class="flex items-center gap-2">
              <img
                v-if="c.other_avatar_url"
                :src="c.other_avatar_url"
                class="w-8 h-8 rounded-full object-cover"
              />
              <div
                v-else
                class="w-8 h-8 rounded-full bg-white/10 grid place-items-center text-xs"
              >
                {{ (c.other_username || 'U').slice(0,1).toUpperCase() }}
              </div>
              <div class="min-w-0 flex-1">
                <div class="text-sm truncate flex items-center gap-1">
                  {{ c.other_username || 'Unknown user' }}
                  <span v-if="c.source === 'friend' && !c.id" class="text-[9px] px-1 rounded bg-white/10 text-white/50">friend</span>
                </div>
                <div class="text-[11px] text-white/40 truncate">
                  {{ c.last_message || (c.source === 'friend' ? 'Tap to chat' : 'No messages yet') }}
                </div>
              </div>
            </div>
          </button>
        </div>
      </aside>

      <section class="conversation-panel eter-panel flex flex-col min-w-0" aria-label="Conversation">
        <header class="px-4 py-3 border-b border-white/5 flex items-center gap-3">
          <button class="chat-back" @click="mobileThreadOpen = false">← Chats</button>
          <div class="flex-1">
            <div class="text-sm font-semibold">
              {{ conversations.find(c => c.id === currentConvId)?.other_username || 'Select chat' }}
            </div>
            <div class="text-xs text-white/40">
              Direct chat
              <span v-if="pendingDirect" class="ml-1 text-[10px] text-white/25">opening...</span>
            </div>
          </div>
        </header>

        <div
          ref="messageViewport"
          class="message-viewport flex-1 overflow-y-auto px-4 py-4"
          tabindex="0" aria-label="Message history"
        >
          <p v-if="messageError" class="chat-error" role="alert">{{ messageError }} <button @click="thread.refresh()">Refresh</button></p>
          <p v-if="connectionStatus" class="chat-status" role="status">{{ connectionStatus }} <button @click="thread.refresh()">Refresh</button></p>
          <p v-if="loadingMessages && !messages.length" class="chat-status" role="status">Loading conversation…</p>
          <button v-if="hasMoreOlder" class="load-older glass-btn" :disabled="loadingOlder || loadingMessages" @click="loadOlderMessages">{{ loadingOlder ? 'Loading…' : 'Load earlier messages' }}</button>
          <p v-if="currentConvId && !loadingMessages && !messageError && !messages.length" class="chat-status">No messages yet. Say hello.</p>
          <div v-if="loadingOlder" class="text-xs text-white/40 text-center mb-2">Loading older messages...</div>

          <template v-if="currentConvId">
            <div
              v-for="m in messages"
              :key="m.id"
              class="msg-row"
            >
              <div
                class="msg"
                :class="{ mine: m.sender_id === myId }"
              >
                <div class="bubble">
                  {{ m.body }}
                </div>
                <div class="time">
                  {{ new Date(m.created_at).toLocaleTimeString() }}
                </div>
              </div>
            </div>
          </template>

          <div v-if="!currentConvId && !pendingDirect" class="text-sm text-white/30 mt-8 text-center">
            Select a conversation or click on a friend.
          </div>
        </div>

        <form class="message-composer" @submit.prevent="sendMessage">
          <label class="sr-only" for="message-draft">Write a message</label>
          <textarea id="message-draft" v-model="text" rows="2" maxlength="4000" placeholder="Write a message…"
            :disabled="!currentConvId" @keydown.enter.exact="event => { if (!event.isComposing) { event.preventDefault(); sendMessage() } }" />
          <button class="cta" type="submit" :disabled="sending || !currentConvId || !text.trim()">{{ sending ? 'Sending…' : 'Send' }}</button>
          <span class="composer-hint">Shift + Enter for a new line · {{ text.length }}/4000</span>
        </form>
      </section>
    </div>
    </section>
    </div>
  </main>
</template>

<style scoped>
.messages-page {
  padding-top: 24px;
}

.messages-shell {
  padding-top: 0;
}

.conv-item{
  width:100%;
  text-align:left;
  border:1px solid transparent;
  background: rgba(255,255,255,.01);
  border-radius: 2px;
  padding:.4rem .45rem;
  transition: background .12s ease, border .12s ease;
}
.conv-item:hover{ background: rgba(255,255,255,.04); }
.conv-item.active{
  background: rgba(239,58,43,.12);
  border-color: rgba(239,58,43,.35);
}
.msg-row {
  margin-bottom: 8px;
}
.msg{
  display:flex;
  flex-direction:column;
  max-width: 58%;
}
.msg.mine{
  margin-left:auto;
  align-items:flex-end;
}
.bubble{
  background: rgba(255,255,255,.04);
  border: 1px solid rgba(255,255,255,.04);
  border-radius: 2px;
  padding:.35rem .7rem .4rem;
  font-size:.875rem;
  line-height:1.3;
  width: fit-content;
  word-break: break-word;
}
.msg.mine .bubble{
  background: rgba(239,58,43,.12);
  border-color: rgba(239,58,43,.18);
}
.time{
  font-size:12px;
  color:rgba(255,255,255,.6);
  margin-top:.15rem;
}

.messages-layout { display:flex; gap:16px; height:calc(100dvh - 130px); min-height:420px; }
.conversation-sidebar { width:288px; flex-shrink:0; min-height:0; }
.conversation-panel { flex:1; min-height:0; }
.message-viewport { min-height:0; overflow-anchor:none; }
.bubble { white-space:pre-wrap; overflow-wrap:anywhere; }
.chat-back { display:none; }
.chat-error { padding:12px; color:#ffaaa0; font-size:14px; }
.chat-error button, .chat-status button { text-decoration:underline; margin-left:8px; }
.chat-status { padding:12px; color:rgba(255,255,255,.7); font-size:14px; }
.load-older { display:block; margin:0 auto 16px; padding:10px 16px; border:1px solid #ffffff30; border-radius: 2px; font-size:14px; }
.message-composer { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:8px; padding:12px; border-top:1px solid #ffffff16; }
.message-composer textarea { min-width:0; resize:vertical; max-height:180px; background:#ffffff08; color:inherit; border:1px solid #ffffff25; border-radius: 2px; padding:10px 12px; font:inherit; }
.composer-hint { grid-column:1/-1; color:rgba(255,255,255,.6); font-size:12px; }
@media (max-width:767px) {
  .messages-layout { height:calc(100dvh - 125px); min-height:360px; }
  .conversation-sidebar { width:100%; }
  .conversation-panel { display:none; }
  .is-thread-open .conversation-sidebar { display:none; }
  .is-thread-open .conversation-panel { display:flex; }
  .chat-back { display:block; min-height:44px; padding-right:12px; }
  .msg { max-width:90%; }
}
</style>
