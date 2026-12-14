import { computed, ref } from 'vue'
import type { SupabaseClient } from '@supabase/supabase-js'

export type MessageRow = {
  id: string
  conversation_id: string
  sender_id: string | null
  body: string | null
  created_at: string
}
const PAGE_SIZE = 50
const failureMessage = (error: unknown) => error && typeof error === 'object' && 'message' in error
  ? String(error.message) : 'Unable to load messages. Please retry.'
const order = (a: MessageRow, b: MessageRow) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)
function merge(existing: MessageRow[], incoming: MessageRow[]) {
  return [...new Map([...existing, ...incoming].map(row => [row.id, row])).values()].sort(order)
}

// Every asynchronous operation belongs to one selection. Late responses cannot
// overwrite a different conversation, its draft, or its loading/error state.
export function useMessageThread(
  client: SupabaseClient,
  userId: () => string | null,
  decode: (conversationId: string, row: MessageRow) => Promise<string>,
  preview: (conversationId: string, body: string | null, createdAt: string) => void,
  received: () => void = () => {}
) {
  const currentConvId = ref<string | null>(null)
  const messages = ref<MessageRow[]>([])
  const loadingMessages = ref(false), loadingOlder = ref(false), hasMoreOlder = ref(false)
  const messageError = ref(''), connectionStatus = ref('')
  const drafts = ref<Record<string, string>>({})
  const pendingSends = ref(new Set<string>())
  const sending = computed(() => !!currentConvId.value && pendingSends.value.has(currentConvId.value))
  const text = computed({
    get: () => currentConvId.value ? drafts.value[currentConvId.value] || '' : '',
    set: value => { if (currentConvId.value) drafts.value[currentConvId.value] = value }
  })
  let revision = 0, disposed = false
  let channel: ReturnType<SupabaseClient['channel']> | null = null
  const active = (id: string, version: number) => !disposed && currentConvId.value === id && revision === version
  const decodeRows = (rows: MessageRow[]) => Promise.all(rows.map(async row => ({ ...row, body: await decode(row.conversation_id, row) })))
  function unsubscribe() {
    if (channel) void Promise.resolve(client.removeChannel(channel)).catch(() => {})
    channel = null
  }
  async function refresh(id = currentConvId.value, version = revision) {
    if (!id || !active(id, version)) return
    loadingMessages.value = true
    messageError.value = ''
    try {
      const { data, error } = await client.from('messages').select('id,conversation_id,sender_id,body,created_at')
        .eq('conversation_id', id).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(PAGE_SIZE)
      if (error) throw error
      const rows = await decodeRows(data ?? [])
      if (!active(id, version)) return
      const firstPage = messages.value.length === 0
      messages.value = merge(rows, messages.value)
      if (firstPage || !hasMoreOlder.value && messages.value.length <= PAGE_SIZE) hasMoreOlder.value = (data?.length ?? 0) === PAGE_SIZE
      const newest = messages.value[messages.value.length - 1]
      if (newest) preview(id, newest.body, newest.created_at)
    } catch (error) { if (active(id, version)) messageError.value = failureMessage(error) }
    finally { if (active(id, version)) loadingMessages.value = false }
  }
  async function selectConversation(id: string | null) {
    if (disposed) return
    const version = ++revision
    unsubscribe()
    currentConvId.value = id
    messages.value = []
    messageError.value = ''; connectionStatus.value = ''
    loadingMessages.value = false; loadingOlder.value = false; hasMoreOlder.value = false
    if (!id) return
    channel = client.channel(`messages-${id}-${version}`).on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${id}`
    }, async payload => {
      try {
        const row = payload.new as MessageRow
        if (row.conversation_id !== id) return
        const body = await decode(id, row)
        if (!active(id, version)) return
        messages.value = merge(messages.value, [{ ...row, body }])
        preview(id, body, row.created_at)
        received()
      } catch { if (active(id, version)) messageError.value = 'A message could not be loaded. Please refresh the conversation.' }
    }).subscribe(status => {
      if (!active(id, version)) return
      connectionStatus.value = status === 'SUBSCRIBED' ? '' : 'Live updates are reconnecting. You can refresh the conversation.'
      // Catch messages sent while the subscription was connecting, including reconnects.
      if (status === 'SUBSCRIBED') void refresh(id, version)
    })
    await refresh(id, version)
  }
  async function loadOlderMessages() {
    const id = currentConvId.value, version = revision, oldest = messages.value[0]
    if (!id || !oldest || loadingOlder.value || loadingMessages.value || !hasMoreOlder.value) return false
    loadingOlder.value = true; messageError.value = ''
    try {
      const { data, error } = await client.from('messages').select('id,conversation_id,sender_id,body,created_at')
        .eq('conversation_id', id)
        .or(`created_at.lt.${oldest.created_at},and(created_at.eq.${oldest.created_at},id.lt.${oldest.id})`)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(PAGE_SIZE)
      if (error) throw error
      const rows = await decodeRows(data ?? [])
      if (!active(id, version)) return false
      messages.value = merge(messages.value, rows)
      hasMoreOlder.value = (data?.length ?? 0) === PAGE_SIZE
      return true
    } catch (error) { if (active(id, version)) messageError.value = failureMessage(error); return false }
    finally { if (active(id, version)) loadingOlder.value = false }
  }
  async function sendMessage() {
    const id = currentConvId.value, version = revision, sender = userId(), draft = text.value
    const body = draft.trim()
    if (!id || !sender || !body || pendingSends.value.has(id) || disposed) return false
    if (body.length > 4000) { messageError.value = 'Keep your message within 4,000 characters.'; return false }
    pendingSends.value.add(id); messageError.value = ''
    try {
      const { data, error } = await client.from('messages').insert({ conversation_id: id, sender_id: sender, body })
        .select('id,conversation_id,sender_id,body,created_at').single()
      if (error) throw error
      if (!data) throw new Error('The server did not confirm this message.')
      if (drafts.value[id] === draft) drafts.value[id] = ''
      if (!disposed) preview(id, data.body, data.created_at)
      if (active(id, version)) messages.value = merge(messages.value, [data])
      return true
    } catch (error) { if (active(id, version)) messageError.value = failureMessage(error); return false }
    finally { pendingSends.value.delete(id) }
  }
  function dispose() { disposed = true; revision++; unsubscribe() }
  return { currentConvId, messages, text, sending, loadingMessages, loadingOlder, hasMoreOlder,
    messageError, connectionStatus, selectConversation, refresh, loadOlderMessages, sendMessage, dispose }
}
