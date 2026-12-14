import { resolveGameLink } from './gameLink'
const link = resolveGameLink(import.meta.env.VITE_GAME_URL, import.meta.env.DEV ? import.meta.env.VITE_DEV_GAME_URL : undefined, import.meta.env.DEV)
export const gameUrl = link.url
export const gameIsLocal = link.local
