import type { Character } from '../../assets/mascots'
import type { Action, Ball, Game, Series, Format, Seat } from '@one-wicket/game-engine'
import type { Snapshot } from '@one-wicket/shared'
import type { Difficulty } from './bot'
interface Base {
  series: Series
  advanceMatch: () => void
  changeFormat: () => void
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
        reset: (level: Difficulty, format?: Format) => void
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

// The game is in local batting order. Series wins are in the room's seat order.
// In Play all the player who lost the last game can still win the series.
export function wonResult(game: Pick<Game, 'winner'>, series: Pick<Series, 'winner'>, me: Seat) {
  return series.winner === null ? game.winner === 0 : series.winner === me
}
