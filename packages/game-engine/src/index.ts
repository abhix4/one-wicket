// A serializable match. Seat 0 calls the toss. Neither seat is inherently a bot.
import { validOvers } from './series'
export * from './series'
export { lastBall } from './lastBall'
export const balls = [1, 2, 3, 4, 5, 6] as const
export type Ball = (typeof balls)[number]
export type Seat = 0 | 1
export type Parity = 'Odd' | 'Even'
export type Phase =
  'CALL' | 'PICK' | 'LOCKED' | 'REVEAL' | 'ROLE' | 'RESULT' | 'BREAK' | 'SUDDEN_DEATH' | 'COMPLETE'
export type Pair = readonly [Ball, Ball]
export interface Delivery {
  moves: Pair
  runs: number
  wicket: boolean
}
export interface Innings {
  batter: Seat
  score: number
  limit: number
  target: number | null
  history: readonly Delivery[]
}
export interface Game {
  overs?: number
  phase: Phase
  turn: number
  call?: Parity
  toss?: { sum: number; parity: Parity; winner: Seat; moves: Pair }
  picks: readonly [Ball | null, Ball | null]
  innings: readonly Innings[]
  winner?: Seat
}
export type Action =
  | { type: 'call'; call: Parity }
  | { type: 'pick'; seat: Seat; number: number; turn: number }
  | { type: 'role'; seat: Seat; role: 'Bat' | 'Bowl' }
  | { type: 'advance' }

export const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0)
export function isBall(n: number): n is Ball {
  return Number.isInteger(n) && n >= 1 && n <= 6
}
export function reset(overs = 1): Game {
  if (!validOvers(overs)) throw new RangeError('Overs must be an integer from 1 to 20')
  return {
    ...(overs === 1 ? {} : { overs }),
    phase: 'CALL',
    turn: 0,
    picks: [null, null],
    innings: [],
  }
}
export function toss(call: Parity, moves: Pair): NonNullable<Game['toss']> {
  const sum = moves[0] + moves[1]
  const parity = sum % 2 ? 'Odd' : 'Even'
  return { moves, sum, parity, winner: call === parity ? 0 : 1 }
}
export function resolve(batter: Seat, moves: Pair): Delivery {
  const wicket = moves[0] === moves[1]
  return { moves, wicket, runs: wicket ? 0 : moves[batter] }
}
export function remaining(i: Innings) {
  return i.limit - i.history.length
}
export function needed(i: Innings) {
  return i.target === null ? null : Math.max(0, i.target - i.score)
}
export function finished(i: Innings) {
  return remaining(i) === 0 || !!i.history.at(-1)?.wicket || needed(i) === 0
}
export function score(i: Innings, moves: Pair): Innings {
  if (finished(i)) return i
  const delivery = resolve(i.batter, moves)
  return { ...i, score: i.score + delivery.runs, history: [...i.history, delivery] }
}
export function outcome(i: Innings): 'next' | 'break' | 'tie' | Seat {
  if (!finished(i)) return 'next'
  if (i.target === null) return 'break'
  if (i.score === i.target - 1) return 'tie'
  return i.score >= i.target ? i.batter : other(i.batter)
}
function newTurn(g: Game): Game {
  return { ...g, phase: 'PICK', turn: g.turn + 1, picks: [null, null] }
}
function start(g: Game, batter: Seat): Game {
  const previous = g.innings.at(-1)
  const innings: Innings = {
    batter,
    score: 0,
    limit: g.innings.length >= 2 ? 1 : (g.overs ?? 1) * 6,
    target: g.innings.length % 2 && previous ? previous.score + 1 : null,
    history: [],
  }
  return newTurn({ ...g, innings: [...g.innings, innings] })
}
function advance(g: Game): Game {
  const current = g.innings.at(-1)
  switch (g.phase) {
    case 'LOCKED':
      return { ...g, phase: 'REVEAL' }
    case 'REVEAL': {
      const moves = g.picks as Pair
      if (!current) return { ...g, phase: 'ROLE', toss: toss(g.call!, moves) }
      return { ...g, phase: 'RESULT', innings: [...g.innings.slice(0, -1), score(current, moves)] }
    }
    case 'RESULT': {
      const result = outcome(current!)
      if (result === 'next') return newTurn(g)
      if (result === 'break') return { ...g, phase: 'BREAK' }
      if (result === 'tie') return { ...g, phase: 'SUDDEN_DEATH' }
      return { ...g, phase: 'COMPLETE', winner: result }
    }
    case 'BREAK':
      return start(g, other(current!.batter))
    // As in a super over, the team that just chased sets the next target.
    case 'SUDDEN_DEATH':
      return start(g, current!.batter)
    default:
      return g
  }
}
// Invalid or stale submissions are no-ops and preserve reference identity.
export function transition(g: Game, action: Action): Game {
  switch (action.type) {
    case 'call':
      if (g.phase !== 'CALL' || (action.call !== 'Odd' && action.call !== 'Even')) return g
      return newTurn({ ...g, call: action.call })
    case 'pick': {
      const { seat, number, turn } = action
      if (
        g.phase !== 'PICK' ||
        turn !== g.turn ||
        !isBall(number) ||
        (seat !== 0 && seat !== 1) ||
        g.picks[seat] !== null
      )
        return g
      const picks: [Ball | null, Ball | null] = [...g.picks]
      picks[seat] = number
      return { ...g, picks, phase: picks.includes(null) ? 'PICK' : 'LOCKED' }
    }
    case 'role':
      if (
        g.phase !== 'ROLE' ||
        action.seat !== g.toss!.winner ||
        (action.role !== 'Bat' && action.role !== 'Bowl')
      )
        return g
      return start(g, action.role === 'Bat' ? action.seat : other(action.seat))
    case 'advance':
      return advance(g)
    default:
      return g
  }
}
export function margin(g: Game): string {
  const last = g.innings.at(-1)
  if (!last || g.winner === undefined) return ''
  if (last.batter === g.winner) return '1 wicket'
  const runs = last.target! - 1 - last.score
  return runs + ' run' + (runs === 1 ? '' : 's')
}
