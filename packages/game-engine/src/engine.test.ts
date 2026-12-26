import { describe, it, expect } from 'vitest'
import {
  balls,
  margin,
  needed,
  remaining,
  reset,
  resolve,
  toss,
  transition,
  type Ball,
  type Game,
  type Pair,
  type Seat,
} from './index'

function play(g: Game, a: Ball, b: Ball) {
  const first = transition(g, { type: 'pick', seat: 0, number: a, turn: g.turn })
  const locked = transition(first, { type: 'pick', seat: 1, number: b, turn: g.turn })
  expect(locked.phase).toBe('LOCKED')
  return advance(advance(locked))
}
const advance = (g: Game) => transition(g, { type: 'advance' })
const call = () => transition(reset(), { type: 'call', call: 'Odd' })
function start(bat: Seat = 0) {
  const g = play(call(), 2, 3)
  return transition(g, { type: 'role', seat: 0, role: bat === 0 ? 'Bat' : 'Bowl' })
}
function delivery(g: Game, a: Ball, b: Ball) {
  return advance(play(g, a, b))
}
const wicket = (g: Game) => delivery(g, 1, 1)
const innings = (g: Game) => g.innings.at(-1)!
function over(a: Ball, b: Ball) {
  let g = start()
  for (let j = 0; j < 6; j++) g = delivery(g, a, b)
  return g
}
describe('all possible pairs', () => {
  for (const a of balls)
    for (const b of balls)
      it(a + ' against ' + b, () => {
        const moves: Pair = [a, b]
        expect(resolve(0, moves)).toEqual({ moves, wicket: a === b, runs: a === b ? 0 : a })
        expect(resolve(1, moves).runs).toBe(a === b ? 0 : b)
        expect(toss('Even', moves).winner).toBe((a + b) % 2)
        expect(toss('Odd', moves).winner).toBe(1 - ((a + b) % 2))
      })
})
describe('transitions and validation', () => {
  it('only the winner can choose who bats', () => {
    const g = play(call(), 1, 1)
    expect(g.toss).toMatchObject({ sum: 2, parity: 'Even', winner: 1 })
    expect(transition(g, { type: 'role', seat: 0, role: 'Bat' })).toBe(g)
    expect(innings(transition(g, { type: 'role', seat: 1, role: 'Bat' })).batter).toBe(1)
    expect(innings(start(1)).batter).toBe(1)
  })
  it.each([0, 7, -1, 2.5, NaN, Infinity, '3', null])('rejects %s', (n) => {
    const g = start()
    expect(transition(g, { type: 'pick', number: n as number, seat: 0, turn: g.turn })).toBe(g)
  })
  it('prevents duplicate, stale and premature selections and premature scoring', () => {
    const g = start()
    const action = { type: 'pick', number: 4, seat: 1, turn: g.turn } as const
    const first = transition(g, action)
    expect(first.picks).toEqual([null, 4])
    expect(transition(first, { ...action, number: 6 })).toBe(first)
    expect(advance(first)).toBe(first)
    const lock = transition(first, { ...action, seat: 0, number: 6 })
    expect(transition(lock, action)).toBe(lock)
    const revealing = advance(lock)
    expect(innings(revealing).score).toBe(0)
    const next = advance(advance(revealing))
    expect(transition(next, action)).toBe(next)
    expect(innings(next).score).toBe(6)
    expect(g.picks).toEqual([null, null])
  })
  it('resets all toss, delivery, and outcome data', () => {
    const ended = delivery(advance(wicket(start())), 4, 3)
    expect(ended.phase).toBe('COMPLETE')
    expect(advance(ended)).toBe(ended)
    expect(reset()).toEqual({ turn: 0, picks: [null, null], phase: 'CALL', innings: [] })
  })
})
describe('innings and wins', () => {
  it('first-ball wicket, zero and a successful first-ball chase', () => {
    const end = wicket(start())
    expect(end.phase).toBe('BREAK')
    expect(innings(end)).toMatchObject({ score: 0, history: [{ wicket: true }] })
    const chase = advance(end)
    expect(needed(innings(chase))).toBe(1)
    const finish = delivery(chase, 1, 2)
    expect(finish).toMatchObject({ phase: 'COMPLETE', winner: 1 })
    expect(margin(finish)).toBe('1 wicket')
    expect(remaining(innings(finish))).toBe(5)
  })
  it('wicket on the final delivery still uses one delivery and no runs', () => {
    let g = start()
    for (let j = 0; j < 5; j++) g = delivery(g, 2, 6)
    g = wicket(g)
    expect(g.phase).toBe('BREAK')
    expect(innings(g).score).toBe(10)
    expect(remaining(innings(g))).toBe(0)
    expect(innings(advance(g)).target).toBe(11)
  })
  it('scores 36 and defends through six further deliveries', () => {
    const first = over(6, 2)
    expect(innings(first).score).toBe(36)
    let chase = advance(first)
    expect(innings(chase).target).toBe(37)
    for (let j = 0; j < 6; j++) chase = delivery(chase, 6, 5)
    expect(chase).toMatchObject({ winner: 0, phase: 'COMPLETE' })
    expect(margin(chase)).toBe('6 runs')
  })
  it('stops the chase exactly on crossing the target', () => {
    let chase = advance(over(1, 4))
    chase = delivery(chase, 2, 6)
    expect(needed(innings(chase))).toBe(1)
    expect(chase.phase).toBe('PICK')
    expect(delivery(chase, 6, 1).winner).toBe(1)
  })
  it('a failed chase by wicket awards the correct run margin', () => {
    const first = wicket(delivery(start(1), 3, 5))
    const ended = wicket(delivery(advance(first), 4, 6))
    expect(ended.winner).toBe(1)
    expect(margin(ended)).toBe('1 run')
  })
  it('repeated sudden death gives each side one delivery and resets targets', () => {
    let g = wicket(advance(wicket(start())))
    for (let j = 0; j < 3; j++) {
      expect(g.phase).toBe('SUDDEN_DEATH')
      g = advance(g)
      expect(innings(g)).toMatchObject({ limit: 1, target: null, score: 0 })
      g = advance(delivery(g, 6, 4))
      expect(innings(g).target).toBe(innings(g).batter === 0 ? 5 : 7)
      g = delivery(g, 4, 6)
    }
    expect(g.phase).toBe('SUDDEN_DEATH')
    const end = delivery(advance(wicket(advance(g))), 4, 6)
    expect(end.phase).toBe('COMPLETE')
    expect(end.innings).toHaveLength(10)
    expect(end.winner).toBe(innings(end).batter)
  })
  it('a tie after twelve deliveries starts sudden death', () => {
    let chase = advance(over(6, 2))
    for (let j = 0; j < 6; j++) chase = delivery(chase, 1, 6)
    expect(chase.phase).toBe('SUDDEN_DEATH')
  })
})
