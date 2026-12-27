import { describe, expect, it } from 'vitest'
import {
  concede,
  createSeries,
  nextMatch,
  overNotation,
  quickPlay,
  recordResult,
  replaySeries,
  reset,
  transition,
  validFormat,
  type Ball,
  type Format,
  type Game,
} from './index'

const advance = (g: Game) => transition(g, { type: 'advance' })
function ball(g: Game, one: Ball, two: Ball) {
  const first = transition(g, { type: 'pick', seat: 0, number: one, turn: g.turn })
  const locked = transition(first, { type: 'pick', seat: 1, number: two, turn: g.turn })
  const result = advance(advance(locked))
  return result.phase === 'RESULT' ? advance(result) : result
}
function batting(overs: number) {
  const call = transition(reset(overs), { type: 'call', call: 'Odd' })
  return transition(ball(call, 4, 3), { type: 'role', seat: 0, role: 'Bat' })
}
function finish(overs: number, winner: 0 | 1) {
  let g = batting(overs)
  if (!winner) g = ball(g, 1, 2)
  g = advance(ball(g, 4, 4))
  return winner ? ball(g, 1, 2) : ball(g, 1, 1)
}
describe('formats and overs', () => {
  it('rejects impossible schedules at the engine boundary', () => {
    const f = quickPlay()
    for (const v of [
      null,
      undefined,
      {},
      { ...f, matches: 2, overs: [1, 1] },
      { ...f, matches: 3 },
      { ...f, overs: [1, 2] },
      { ...f, finish: 'all' },
      { ...f, finish: 'first' },
      { ...f, extra: 1 },
      { ...f, overs: Array(1) },
    ]) {
      expect(validFormat(v)).toBe(false)
    }
    for (const n of [0, 1.1, 21, NaN, Infinity, -1]) {
      expect(() => reset(n)).toThrow()
      expect(() => createSeries({ ...f, overs: [n] })).toThrow()
    }
    const mixed: Format = { matches: 3, finish: 'bestOf', overs: [1, 2, 5] }
    expect(validFormat(mixed)).toBe(true)
    expect(validFormat(mixed, true)).toBe(false)
    const series = createSeries(mixed)
    mixed.overs[0] = 16
    expect(series.format.overs).toEqual([1, 2, 5])
  })
  it.each([1, 2, 3, 5, 10, 20])(
    'allows %i overs in both innings, with a first-ball wicket',
    (n) => {
      const first = ball(batting(n), 4, 4)
      expect(first.phase).toBe('BREAK')
      expect(first.innings[0]).toMatchObject({ score: 0, limit: n * 6 })
      const chase = advance(first)
      expect(chase.innings[1]).toMatchObject({ target: 1, limit: n * 6 })
      expect(ball(chase, 1, 6)).toMatchObject({ winner: 1, phase: 'COMPLETE' })
    },
  )
  it('scores all 120 deliveries and accepts a legal tied 720 chase only once', () => {
    const notation = new Map([
      [5, '0.5'],
      [6, '1.0'],
      [7, '1.1'],
      [120, '20.0'],
    ])
    let g = batting(20)
    for (let n = 1; n <= 120; n++) {
      g = ball(g, 6, 1)
      if (notation.has(n)) expect(overNotation(g.innings[0].history.length)).toBe(notation.get(n))
      expect(g.innings[0].score).toEqual(n * 6)
    }
    expect(g.phase).toBe('BREAK')
    g = advance(g)
    for (let n = 1; n <= 120; n++) {
      g = ball(g, 1, 6)
      expect(g.innings[1].target).toBe(721)
    }
    expect(g.phase).toBe('SUDDEN_DEATH')
    expect(advance(g).innings[2].limit).toBe(1)
  })
  it('carries the target across overs and finishes on ball seven', () => {
    let g = batting(2)
    for (let i = 0; i < 6; i++) g = ball(g, 1, 2)
    g = advance(ball(g, 5, 5))
    for (let i = 0; i < 6; i++) g = ball(g, 2, 1)
    expect(g.innings[1]).toMatchObject({ target: 7, score: 6 })
    expect(ball(g, 3, 1)).toMatchObject({ phase: 'COMPLETE', winner: 1 })
  })
})
describe('series results', () => {
  for (const matches of [1, 3, 5, 7] as const)
    for (const finishRule of matches === 1 ? (['bestOf'] as const) : (['bestOf', 'all'] as const)) {
      it(
        finishRule +
          ' ' +
          matches +
          ' observes its finish rule, validates IDs and replays from zero',
        () => {
          const overs = [1, 2, 5, 3, 10, 20, 4].slice(0, matches)
          let series = createSeries({ matches, finish: finishRule, overs })
          const count = finishRule === 'all' ? matches : Math.floor(matches / 2) + 1
          const ids = new Set()
          for (let n = 0; n < count; n++) {
            const { matchId } = series
            expect(series.index).toBe(n)
            expect(series.winner).toBeNull()
            expect(nextMatch(series, matchId)).toBe(series)
            ids.add(matchId)
            const winner = n <= Math.floor(matches / 2) ? 0 : 1
            const g = finish(overs[n], winner)
            expect(recordResult(series, 'old', g)).toBe(series)
            series = recordResult(series, matchId, g)
            expect(series.cards).toHaveLength(n + 1)
            expect(recordResult(series, matchId, g)).toBe(series)
            series = nextMatch(series, matchId)
            expect(recordResult(series, matchId, g)).toBe(series)
          }
          expect(ids.size).toEqual(count)
          expect(series.winner).toBe(0)
          expect(series.cards).toHaveLength(count)
          const replay = replaySeries(series)
          expect(replay).toMatchObject({
            index: 0,
            wins: [0, 0],
            cards: [],
            winner: null,
            format: series.format,
          })
          expect(replay.id).not.toBe(series.id)
          expect(replay.matchId).not.toBe(series.matchId)
        },
      )
    }
  it('counts multiple sudden deaths once and concedes only unplayed games', () => {
    let s = createSeries({ matches: 3, finish: 'bestOf', overs: [1, 2, 5] })
    let game = ball(advance(ball(batting(1), 4, 4)), 2, 2)
    game = ball(advance(ball(advance(game), 2, 2)), 3, 3)
    game = ball(advance(ball(advance(game), 4, 4)), 1, 2)
    expect(game.phase).toBe('COMPLETE')
    s = recordResult(s, s.matchId, game)
    expect(s.wins).toEqual([0, 1])
    expect(s.cards[0].innings).toHaveLength(6)
    const end = concede(s, 1)
    expect(end.winner).toBe(0)
    expect(end.cards).toEqual(s.cards)
    expect(end.wins).toEqual([0, 1])
    expect(nextMatch(end, end.matchId)).toBe(end)
  })
})
