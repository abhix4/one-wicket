import { reset, score, type Game, type Innings, type Pair } from './index'

// A standalone chase. No saved session, toss or predetermined sixth delivery.
export function lastBall(): Game {
  const chase: Innings = { batter: 0, limit: 6, target: 14, score: 0, history: [] }
  const played: Pair[] = [
    [1, 3],
    [3, 5],
    [2, 1],
    [3, 4],
    [1, 6],
  ]
  return {
    ...reset(),
    phase: 'PICK',
    turn: played.length + 1,
    innings: [played.reduce(score, chase)],
  }
}
