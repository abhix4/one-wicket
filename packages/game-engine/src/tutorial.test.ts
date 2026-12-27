import { it, expect } from 'vitest'
import {
  balls,
  lastBall,
  needed,
  quickPlay,
  remaining,
  reset,
  transition,
  type Ball,
} from './index'

it('Four to win reveals both numbers before scoring and reaches the last-ball challenge', () => {
  const format = quickPlay()
  expect(format).toMatchObject({ matches: 1, overs: [1] })
  let game = transition(reset(format.overs[0]), { type: 'call', call: 'Odd' })

  function play(you: Ball, mira: Ball) {
    expect(game.phase).toBe('PICK')
    const { turn } = game
    const first = transition(game, { type: 'pick', seat: 0, number: you, turn })
    const locked = transition(first, { type: 'pick', seat: 1, number: mira, turn })
    expect(locked.phase).toBe('LOCKED')
    const reveal = transition(locked, { type: 'advance' })
    expect(reveal.phase).toBe('REVEAL')
    expect(reveal.picks).toEqual([you, mira])
    expect(reveal.innings).toEqual(game.innings)
    game = transition(reveal, { type: 'advance' })
  }

  function delivery(you: Ball, mira: Ball, score: number) {
    play(you, mira)
    expect(game.phase).toBe('RESULT')
    expect(game.innings.at(-1)?.score).toBe(score)
    game = transition(game, { type: 'advance' })
  }

  play(4, 3)
  expect(game.toss).toEqual({ sum: 7, parity: 'Odd', winner: 0, moves: [4, 3] })
  game = transition(game, { type: 'role', seat: 0, role: 'Bowl' })
  expect(game.innings[0].batter).toBe(1)
  delivery(2, 4, 4)
  delivery(1, 6, 10)
  delivery(5, 3, 13)
  delivery(2, 2, 13)
  expect(game.phase).toBe('BREAK')
  expect(game.innings[0].history.at(-1)?.wicket).toBe(true)

  game = transition(game, { type: 'advance' })
  expect(game.innings[1].batter).toBe(0)
  delivery(1, 3, 1)
  delivery(3, 5, 4)
  delivery(2, 1, 6)
  delivery(3, 4, 9)
  delivery(1, 6, 10)
  expect(game.innings[1]).toEqual(lastBall().innings[0])
  delivery(4, 6, 14)
  expect(game.phase).toBe('COMPLETE')
  expect(game.winner).toBe(0)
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
