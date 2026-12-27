import { expect, it } from 'vitest'
import { wonResult } from './controller'
import { situation } from './Score'
import { resolve, type Innings } from '@one-wicket/game-engine'

it('celebrates the series winner, even after a loss in Play all or a concession between games', () => {
  for (const seat of [0, 1] as const) {
    expect(wonResult({ winner: 1 }, { winner: seat }, seat)).toBe(true)
    expect(wonResult({ winner: 0 }, { winner: seat === 1 ? 0 : 1 }, seat)).toBe(false)
    expect(wonResult({ winner: 0 }, { winner: null }, seat)).toBe(true)
    expect(wonResult({ winner: 1 }, { winner: null }, seat)).toBe(false)
  }
})
it('distinguishes the last possible tie, an attainable win and an unreachable target', () => {
  const chase: Innings = {
    batter: 0,
    score: 714,
    history: Array.from({ length: 119 }, () => resolve(0, [6, 1])),
    target: 721,
    limit: 120,
  }
  expect(situation(chase)).toBe('You need 6 from the final ball to tie.')
  expect(situation({ ...chase, target: 720 })).toBe('You need 6 from the final ball to win.')
  expect(situation({ ...chase, score: 713, batter: 1 })).toBe('They need 8. Only 6 runs possible.')
})
