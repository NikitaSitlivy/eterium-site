import { computed, ref, watch, type Ref } from 'vue'
import { supabase } from '../lib/superbase'

type Profile = {
  id: string
  username: string
  avatar_url: string | null
  created_at: string | null
}

const pageSize = 20

async function getRelations(rows: Profile[], me: string, signal: AbortSignal) {
  const map: Record<string, string> = { [me]: 'self' }
  const others = rows.map(row => row.id).filter(id => id !== me)
  if (!others.length) return map

  const ids = [me, ...others]
  const { data, error } = await supabase
    .from('friendships')
    .select('requester, addressee, status')
    .or('requester.eq.' + me + ',addressee.eq.' + me)
    .in('requester', ids)
    .in('addressee', ids)
    .abortSignal(signal)

  if (error) throw error
  for (const row of data ?? []) {
    const outgoing = row.requester === me
    const other = outgoing ? row.addressee : row.requester
    if (row.status === 'accepted') map[other] = 'friends'
    if (row.status === 'pending') map[other] = outgoing ? 'pending_out' : 'pending_in'
  }
  return map
}

export function usePlayerSearch(myId: Readonly<Ref<string | null>>) {
  const q = ref('')
  const items = ref<Profile[]>([])
  const relations = ref<Record<string, string>>({})
  const total = ref(0)
  const page = ref(1)
  const totalPages = computed(() => Math.ceil(total.value / pageSize))
  const status = ref<'idle' | 'waiting' | 'loading' | 'ready' | 'error'>('idle')
  let request: AbortController | undefined

  // Editing invalidates both steps of the old search immediately, even during the debounce.
  watch([q, myId], ([input, me], _, onCleanup) => {
    page.value = 1
    items.value = []
    relations.value = {}
    total.value = 0
    status.value = 'idle'
    if (!input.trim() || !me) return

    status.value = 'waiting'
    const timer = setTimeout(() => loadPage(1), 1000)
    onCleanup(() => {
      clearTimeout(timer)
      request?.abort()
    })
  })

  async function loadPage(next: number) {
    const term = q.value.trim()
    const me = myId.value
    if (!term || !me || next < 1 || (next > 1 && next > totalPages.value)) return

    request?.abort()
    request = new AbortController()
    const { signal } = request
    status.value = 'loading'
    page.value = next
    const from = (next - 1) * pageSize

    // PostgREST also interprets * as a wildcard in LIKE expressions.
    const literal = term.replace(/[\\%_*]/g, '\\$&')
    try {
      const { data, count, error, status: httpStatus } = await supabase
        .from('profiles')
        .select('id, username, avatar_url, created_at', { count: 'exact' })
        .ilike('username', '%' + literal + '%')
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1)
        .abortSignal(signal)

      if (signal.aborted) return
      // A deletion between requests can remove the last page.
      if (next > 1 && (httpStatus === 416 || (!error && !data?.length))) {
        await loadPage(1)
        return
      }
      if (error) throw error

      const rows: Profile[] = data ?? []
      const friends = await getRelations(rows, me, signal)
      if (signal.aborted) return
      items.value = rows
      relations.value = friends
      total.value = count ?? rows.length
      status.value = 'ready'
    } catch {
      if (!signal.aborted) status.value = 'error'
    }
  }

  return { q, items, relations, total, page, totalPages, status, loadPage }
}
