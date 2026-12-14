/** Reject server credentials before they can enter a browser bundle. */
export function isPublicSupabaseKey(key: string | undefined): boolean {
  if (!key) return false
  if (key.startsWith('sb_publishable_')) return key.length > 'sb_publishable_'.length
  const parts = key.split('.')
  if (parts.length !== 3) return false
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload.role === 'anon'
  } catch { return false }
}

/** Show only our own text; OAuth errors may contain untrusted descriptions. */
export function authLinkError(url: string): string {
  const parsed = new URL(url)
  const hash = new URLSearchParams(parsed.hash.slice(1))
  const code = parsed.searchParams.get('error_code') || hash.get('error_code') ||
    parsed.searchParams.get('error') || hash.get('error')
  if (!code) return ''
  if (code === 'access_denied') return 'Sign-in was cancelled or access was denied. Please try again.'
  if (code === 'otp_expired') return 'This sign-in link has expired. Request a new email and use its latest link.'
  return 'This sign-in link could not be verified. Please sign in again or request a new link.'
}

export function safeAccountRedirect(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || /[\\\u0000-\u0020]/.test(value)) return '/account'
  const base = 'https://eterium.invalid'
  try {
    const parsed = new URL(value, base)
    if (parsed.origin !== base || parsed.pathname === '/login' || parsed.pathname === '/reset') return '/account'
    return parsed.pathname + parsed.search + parsed.hash
  } catch { return '/account' }
}
