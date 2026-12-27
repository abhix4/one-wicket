import type { Character } from '../../assets/mascots'
import type { Action, Ball, Game } from '@one-wicket/game-engine'
import type { Snapshot } from '@one-wicket/shared'
import type { Difficulty } from './bot'
interface Base {
  game: Game
  lag: number
  ready: boolean
  count: number
  rival: { name: string; character: Character }
  send: (action: Action) => void
  pick: (number: Ball) => void
}
export type Match = Base &
  (
    | {
        mode: 'PRACTICE'
        level: Difficulty
        botRole: 'Bat' | 'Bowl'
        next: () => void
        reset: (level: Difficulty) => void
      }
    | {
        mode: 'CASUAL' | 'FRIEND'
        state: Snapshot
        now: number
        alreadyLocked: boolean
        auto: string
        seconds: number
        frozen: boolean
        sending?: boolean
        action: (type: 'REQUEST_REMATCH' | 'ACCEPT_REMATCH' | 'DECLINE_REMATCH') => void
      }
  )
