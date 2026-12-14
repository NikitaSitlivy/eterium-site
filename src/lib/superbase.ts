import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isPublicSupabaseKey, authLinkError } from './authSafety'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const key = ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined)?.trim()
export const authConfigured = !!url && /^https?:\/\//.test(url) && isPublicSupabaseKey(key)
export const authConfigurationMessage = 'Sign-in is temporarily unavailable. Please try again later.'

// Capture callback failures before the SDK consumes URL fragments.
let callbackFailure = authLinkError(location.href)
export function consumeAuthCallbackError() {
  const message = callbackFailure
  callbackFailure = ''
  return message
}

// Keep public pages usable in an unconfigured development environment.
export const supabase: SupabaseClient = authConfigured
  ? createClient(url!, key!, { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true } })
  : new Proxy({} as SupabaseClient, { get() { throw new Error(authConfigurationMessage) } })
