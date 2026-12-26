import { reset, transition, type Action, type Game } from '@one-wicket/game-engine'
import { decide, type Difficulty, type Random } from './bot'

export interface Session {
  level: Difficulty
  game: Game
  delay: number
  botRole: 'Bat' | 'Bowl'
}
export const begin = (level: Difficulty): Session => ({
  level,
  game: reset(),
  delay: 0,
  botRole: 'Bat',
})

// The local driver commits seat 1 in the same synchronous transition that
// opens a turn. Only its visible readiness waits for the thinking timer.
export function update(s: Session, action: Action, random: Random): Session {
  const game = transition(s.game, action)
  if (game === s.game) return s
  if (game.phase === 'PICK' && game.turn !== s.game.turn) {
    const number = decide(s.level, game.innings, random)
    return {
      ...s,
      game: transition(game, { type: 'pick', seat: 1, turn: game.turn, number }),
      delay: 400 + Math.floor(random() * 801),
    }
  }
  if (game.phase === 'ROLE' && game.toss?.winner === 1) {
    return { ...s, game, botRole: random() < 0.55 ? 'Bat' : 'Bowl' }
  }
  return { ...s, game }
}
// Used by deterministic browser tests on the development server.
export function seeded(seed: number): Random {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function randomSource(): Random {
  if (import.meta.env.DEV) {
    const seed = new URLSearchParams(location.search).get('practiceSeed')
    if (seed !== null) return seeded(Number(seed))
  }
  return Math.random
}
