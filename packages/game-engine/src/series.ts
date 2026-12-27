import type { Game, Seat } from './index'

export interface Format {
  matches: 1 | 3 | 5 | 7
  finish: 'bestOf' | 'all'
  overs: number[]
}
export interface Scorecard {
  matchId: string
  winner: Seat
  innings: { batter: Seat; score: number; balls: number; wicket: boolean }[]
}
export interface Series {
  id: string
  format: Format
  index: number
  matchId: string
  wins: [number, number]
  cards: Scorecard[]
  winner: Seat | null
  conceded: Seat | null
}
export const quickPlay = (): Format => ({ matches: 1, finish: 'bestOf', overs: [1] })
export const validOvers = (n: number) => Number.isInteger(n) && n >= 1 && n <= 20
export function validFormat(value: unknown, casual = false): value is Format {
  if (!value || typeof value !== 'object') return false
  const { matches, finish, overs } = value as Format
  return (
    Object.keys(value).length === 3 &&
    [1, 3, 5, 7].includes(matches) &&
    (finish === 'bestOf' || (finish === 'all' && matches !== 1)) &&
    Array.isArray(overs) &&
    overs.length === matches &&
    Array.from(overs).every((n) => validOvers(n) && (!casual || n === overs[0]))
  )
}
export function overNotation(count: number) {
  return Math.floor(count / 6) + '.' + (count % 6)
}
// crypto.randomUUID is restricted on plain HTTP LAN origins.
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-')
}
export function createSeries(
  format: Format = quickPlay(),
  id = newId(),
  matchId = newId(),
): Series {
  if (!validFormat(format)) throw new RangeError('Invalid match format')
  return {
    id,
    format: { ...format, overs: [...format.overs] },
    index: 0,
    matchId,
    wins: [0, 0],
    cards: [],
    winner: null,
    conceded: null,
  }
}
export function recordResult(series: Series, matchId: string, game: Game): Series {
  if (
    series.winner !== null ||
    series.matchId !== matchId ||
    series.cards.length !== series.index ||
    game.phase !== 'COMPLETE' ||
    game.winner === undefined ||
    game.innings.length < 2 ||
    (game.overs ?? 1) !== series.format.overs[series.index]
  )
    return series
  const wins: [number, number] = [...series.wins]
  wins[game.winner]++
  const card: Scorecard = {
    matchId,
    winner: game.winner,
    innings: game.innings.map((i) => ({
      batter: i.batter,
      score: i.score,
      balls: i.history.length,
      wicket: !!i.history.at(-1)?.wicket,
    })),
  }
  const cards = [...series.cards, card]
  const { matches, finish } = series.format
  const done = cards.length === matches || (finish === 'bestOf' && wins[game.winner] > matches / 2)
  return { ...series, wins, cards, winner: done ? (wins[0] > wins[1] ? 0 : 1) : null }
}
export function nextMatch(series: Series, matchId: string): Series {
  if (
    series.matchId !== matchId ||
    series.winner !== null ||
    series.cards.length !== series.index + 1 ||
    series.cards.length >= series.format.matches
  )
    return series
  return { ...series, index: series.index + 1, matchId: newId() }
}
export function concede(series: Series, seat: Seat): Series {
  return series.winner === null ? { ...series, conceded: seat, winner: seat === 0 ? 1 : 0 } : series
}
export const replaySeries = (series: Series) => createSeries(series.format)
