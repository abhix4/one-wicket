import type { Difficulty } from './bot'
export const opponents = {
  Easy: { name: 'Chotu', character: 'chotu', note: 'Chotu picks at random.' },
  Medium: { name: 'Sunny', character: 'sunny', note: 'Sunny spots your favorite shots.' },
  Hard: { name: 'Blaze', character: 'blaze', note: 'Blaze reads patterns and adapts.' },
} as const
export const levels = Object.keys(opponents) as Difficulty[]
