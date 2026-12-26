import type { Profile } from '@one-wicket/shared'

export const avatars = {
  player: 'Skipper',
  bat: 'Batsy',
  ball: 'Cherry',
  cup: 'Goldie',
} as const satisfies Record<Profile['avatar'], string>
