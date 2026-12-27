import { it, expect } from 'vitest'
import { recording } from '../../../tools/tutorial/fixture'
import { balls, needed, remaining, transition } from './index'
import { lastBall } from './lastBall'

it('Four to win follows the edit, revealing both numbers before scoring', () => {
  const { toss, mira, interval, chase, final } = recording()
  expect(toss.result.toss).toEqual({ sum: 7, parity: 'Odd', winner: 0, moves: [4, 3] })
  for (const [i, innings] of [mira, chase].entries()) {
    const expected = i ? [1, 4, 6, 9, 10, 14] : [4, 10, 13, 13]
    const pairs = i
      ? [
          [1, 3],
          [3, 5],
          [2, 1],
          [3, 4],
          [1, 6],
          [4, 6],
        ]
      : [
          [2, 4],
          [1, 6],
          [5, 3],
          [2, 2],
        ]
    expect(innings.map(({ reveal }) => reveal.picks)).toEqual(pairs)
    expect(innings.map(({ result }) => result.innings[i].score)).toEqual(expected)
    for (const { pick, locked, reveal, result } of innings) {
      expect([pick, locked, reveal, result].map((g) => g.phase)).toEqual([
        'PICK',
        'LOCKED',
        'REVEAL',
        'RESULT',
      ])
      expect(pick.innings[i].batter).toBe(i ? 0 : 1)
      expect(reveal.innings[i]).toEqual(pick.innings[i])
    }
  }
  expect(interval.phase).toBe('BREAK')
  expect(interval.innings[0].history.at(-1)?.wicket).toBe(true)
  expect(chase[5].pick.innings[1]).toEqual(lastBall().innings[0])
  expect(final.phase).toBe('COMPLETE')
  expect(final.winner).toBe(0)
})

it('the challenge supports every final ball, including a tie or matching four', () => {
  const start = lastBall()
  expect(start.picks).toEqual([null, null])
  expect(needed(start.innings[0])).toBe(4)
  expect(remaining(start.innings[0])).toBe(1)
  for (const bowl of balls) {
    const turn = start.turn
    const committed = transition(start, { type: 'pick', seat: 1, number: bowl, turn })
    for (const bat of balls) {
      let game = transition(committed, { type: 'pick', seat: 0, number: bat, turn })
      for (let step = 0; step < 3; step++) game = transition(game, { type: 'advance' })
      const total = 10 + (bowl === bat ? 0 : bat)
      expect(game.innings[0].score).toBe(total)
      expect(game.phase).toBe(total === 13 ? 'SUDDEN_DEATH' : 'COMPLETE')
      expect(game.winner).toBe(total === 13 ? undefined : total > 13 ? 0 : 1)
    }
  }
})
