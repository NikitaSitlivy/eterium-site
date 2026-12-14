type Metadata = [title: string, description: string]

export const missingPage: Metadata = ['404 — Page not found | Eterium', 'Return to AGASSU or learn about the game.']

export const pageMetadata: Record<string, Metadata> = {
  '/': ['AGASSU — The stillness is misleading | Eterium', 'Enter AGASSU. Explore an interactive 3D pool, a mysterious portal and an impossible world. Third-person horror by Eterium.'],
  '/games/agassu': ['About the game — AGASSU | Eterium', 'Explore locations from AGASSU, a third-person browser horror game. See in-game screenshots, controls and the 3D preview.'],
  '/support': ['Support AGASSU | Eterium', 'Share the world of AGASSU with your friends.'],
  '/legal': ['Legal | Eterium', 'Read our content policy and terms of service.'],
  '/privacy': ['Privacy Policy | Eterium', 'How Eterium collects, uses and protects account data.'],
  '/login': ['Sign in | Eterium', 'Sign in or create your Eterium account.'],
  '/reset': ['Reset password | Eterium', 'Recover access to your Eterium account.'],
  '/account': ['Account | Eterium', 'Manage your Eterium account.'],
  '/profile': ['Profile | Eterium', 'Manage your Eterium profile.'],
  '/messages': ['Messages | Eterium', 'Your Eterium conversations.'],
  '/inventory': ['Inventory | Eterium', 'Your Eterium inventory.'],
  '/notifications': ['Notifications | Eterium', 'Your Eterium notifications.'],
  '/settings': ['Settings | Eterium', 'Manage your account preferences.'],
  '/users': ['Find players | Eterium', 'Find players on Eterium.'],
}
