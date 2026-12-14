function parse(value?: string) {
  if (!value?.trim()) return null
  try {
    const url = new URL(value.trim())
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url : null
  } catch { return null }
}
export function resolveGameLink(publicUrl: string | undefined, localUrl: string | undefined, development: boolean) {
  const url = development && parse(localUrl) || parse(publicUrl)
  if (!url) return { url: null, local: false }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (local && !development) return { url: null, local: false }
  return { url: url.href, local }
}
