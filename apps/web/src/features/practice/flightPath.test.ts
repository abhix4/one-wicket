import { expect, it } from 'vitest'
import { reset, resolve, type Pair, type Game, type Seat } from '@one-wicket/game-engine'
import { poseAt, type Layout } from './flightPath'

const layout: Layout = {
  width: 1000,
  height: 700,
  origin: { x: 800, y: 600, size: 90 },
  pads: [
    { x: 350, y: 350, size: 125 },
    { x: 650, y: 350, size: 125 },
  ],
  wickets: [
    { x: 100, y: 320, size: 65 },
    { x: 900, y: 320, size: 65 },
  ],
}

function delivery(moves: Pair, batter: Seat = 0): Game {
  const result = resolve(batter, moves)
  return {
    ...reset(),
    phase: 'RESULT',
    picks: moves,
    innings: [{ batter, history: [result], score: result.runs, limit: 6, target: null }],
  }
}
it('hides the bot choice through the approach and flips both prints together', () => {
  const game = delivery([4, 3])
  const locked: Game = { ...game, phase: 'LOCKED' }
  expect(poseAt(locked, 1, layout, 400, 700, false).visible).toBe(false)
  for (const seat of [0, 1] as const) {
    const settled = poseAt(locked, seat, layout, 1199, 700, false)
    expect(settled).toMatchObject({ ...layout.pads[seat], hidden: true, visible: true })
    const reveal: Game = { ...game, phase: 'REVEAL' }
    expect(poseAt(reveal, seat, layout, 150, 0, false).hidden).toBe(true)
    expect(poseAt(reveal, seat, layout, 310, 0, false)).toMatchObject({ hidden: false, lift: 0 })
  }
})
it('sends a six in a high arc and a four along the ground', () => {
  const six = delivery([6, 1]),
    four = delivery([4, 1])
  const peak = poseAt(six, 0, layout, 415, 0, false)
  expect(peak.lift).toBeGreaterThan(layout.pads[0].size)
  expect(peak.trail).toBe(true)
  expect(poseAt(six, 0, layout, 830, 0, false).lift).toBe(0)
  expect(poseAt(four, 0, layout, 275, 0, false).lift).toBeLessThan(8)
  expect(poseAt(four, 0, layout, 550, 0, false).x).toBeGreaterThan(layout.width)
})
it.each([0, 1] as const)('rebounds after impact at seat %i’s stumps', (batter) => {
  const out = delivery([1, 1], batter)
  const distance = (t: number) =>
    Math.abs(poseAt(out, batter === 1 ? 0 : 1, layout, t, 0, false).x - layout.wickets[batter].x)
  expect(distance(320)).toBeLessThan(distance(230))
  expect(distance(320)).toBeLessThan(distance(510))
})
it('keeps the revealed balls stationary when motion is reduced', () => {
  const game = delivery([6, 1])
  expect(poseAt(game, 0, layout, 415, 0, true)).toMatchObject({
    ...layout.pads[0],
    hidden: false,
    lift: 0,
    trail: false,
  })
})

it('dips, bounces and lands without distorting the final digits', () => {
  const game = delivery([4, 2])
  const locked: Game = { ...game, phase: 'LOCKED' }
  const at = (t: number) => poseAt(locked, 0, layout, t, 0, false)
  expect(at(26).lift).toBeLessThan(0)
  expect(at(190).lift).toBeGreaterThan(0)
  expect(at(355).squash).toBeGreaterThan(0)
  expect(at(480)).toMatchObject({ lift: 0, squash: 0, hidden: true })
  const reveal: Game = { ...game, phase: 'REVEAL' }
  for (const seat of [0, 1] as const) {
    expect(poseAt(reveal, seat, layout, 310, 0, false)).toMatchObject({
      lift: 0,
      squash: 0,
      flip: expect.any(Number),
      hidden: false,
    })
    expect(Math.abs(poseAt(reveal, seat, layout, 310, 0, false).flip)).toBe(0)
  }
})
