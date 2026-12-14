import { ref, computed } from 'vue'
import type { User, Session } from '@supabase/supabase-js'
import { authConfigured, authConfigurationMessage, supabase } from '../lib/superbase'

const currentUser = ref<User | null>(null)
const loading = ref(true)
const authError = ref<string | null>(null)
const recoveringPassword = ref(false)
let initialized = false
let initializing: Promise<void> | null = null
let subscription: { unsubscribe(): void } | undefined

let sessionRevision = 0
function subscribeToAuth() {
  if (subscription || !authConfigured) return
  subscription = supabase.auth.onAuthStateChange((event, session) => {
    sessionRevision++
    applySession(session)
    if (event === 'PASSWORD_RECOVERY') recoveringPassword.value = true
    if (event === 'SIGNED_OUT') recoveringPassword.value = false
  }).data.subscription
}

function applySession(session: Session | null) {
  currentUser.value = session?.user ?? null
}

export async function ensureAuthInitialized() {
  if (initialized) return
  if (initializing) return initializing
  initializing = (async () => {
    loading.value = true
    authError.value = null
    try {
      if (!authConfigured) throw new Error(authConfigurationMessage)
      subscribeToAuth()
      const version = sessionRevision
      const { data, error } = await supabase.auth.getSession()
      if (error) throw error
      if (version === sessionRevision) applySession(data.session)
      initialized = true
    } catch (error) {
      authError.value = error instanceof Error ? error.message : 'Unable to restore your session.'
      throw error
    } finally {
      loading.value = false
    }
  })()
  try { await initializing } finally { initializing = null }
}

// Subscribe while the client is initializing, before recovery/OAuth events can be missed.
subscribeToAuth()

export function useAuth() {
  const isAuthed = computed(() => !!currentUser.value)
  async function signIn(email: string, password: string) {
    await ensureAuthInitialized()
    const version = sessionRevision
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    if (version === sessionRevision) applySession(data.session)
  }
  async function signUp(email: string, password: string, username: string) {
    await ensureAuthInitialized()
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) throw new Error('Username: 3–20 letters, digits or _.')
    const { data: existing, error: lookupError } = await supabase.from('profiles')
      .select('id').ilike('username', username.replace(/([\\%_])/g, '\\$1')).maybeSingle()
    if (lookupError) throw lookupError
    if (existing) throw new Error('This username is already taken.')
    const version = sessionRevision
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: { data: { desired_username: username }, emailRedirectTo: new URL('/account', location.origin).href }
    })
    if (error) throw error
    if (version === sessionRevision) applySession(data.session)
    return !!data.session && currentUser.value?.id === data.session.user.id
  }
  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    currentUser.value = null
  }
  return { user: currentUser, isAuthed, loading, authError, recoveringPassword, authConfigured, signIn, signUp, signOut, ensureAuthInitialized }
}
if (import.meta.hot) import.meta.hot.dispose(() => subscription?.unsubscribe())
