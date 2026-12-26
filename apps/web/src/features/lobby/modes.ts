export const modes = [
  {
    id: 'casual',
    name: 'Casual Match',
    description: 'Find a player online. No sign-up.',
    art: 'player',
  },
  {
    id: 'friend',
    name: 'Play a Friend',
    description: 'Create a room or join with a code.',
    art: 'friends',
  },
  {
    id: 'practice',
    name: 'Practice with Bot',
    description: 'Play solo at your own pace.',
    art: 'chotu',
  },
] as const
export type Panel =
  | (typeof modes)[number]['id']
  | 'ranked'
  | 'rules'
  | 'rankings'
  | 'profile'
  | 'About'
  | 'Terms'
  | 'Privacy'
  | 'Feedback'
  | 'menu'
export type OpenPanel = (panel: Panel) => void
