export const modes = [
  {
    id: 'casual',
    name: 'Casual Match',
    description: 'Find a player online. No sign-up.',
  },
  {
    id: 'friend',
    name: 'Play a Friend',
    description: 'Invite a friend or enter a code',
  },
  {
    id: 'practice',
    name: 'Practice with Bot',
    description: 'Pick a rival and play offline',
  },
] as const
export type Panel = 'practice' | 'rules' | 'profile' | 'About' | 'Terms' | 'Privacy' | 'Feedback'
export type Destination = Panel | (typeof modes)[number]['id']
export type OpenPanel = (panel: Destination) => void
