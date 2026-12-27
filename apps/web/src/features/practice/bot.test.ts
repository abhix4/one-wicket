import { expect, it, vi } from 'vitest'
import { balls, resolve, type Innings } from '@one-wicket/game-engine'
import { decide } from './bot'
import { begin, seeded, update } from './session'
const first: Innings = { score: 0, history: [], batter: 0, limit: 6, target: null }
it.each(['Easy', 'Medium', 'Hard'] as const)(
  'commits %s before user input without rerolling',
  (level) => {
    const rng = vi.fn(seeded(82))
    const opening = update(begin(level), { type: 'call', call: 'Even' }, rng)
    const pick = opening.game.picks[1]
    expect(balls).toContain(pick)
    expect(opening.delay).toBeGreaterThanOrEqual(400)
    expect(opening.delay).toBeLessThanOrEqual(1200)
    expect(opening.game.picks[0]).toBeNull()
    rng.mockClear()
    for (const number of balls) {
      const s = update(opening, { type: 'pick', seat: 0, turn: 1, number }, rng)
      expect(s.game.picks).toEqual([number, pick])
      expect(update(s, { type: 'pick', seat: 0, turn: 1, number: 1 }, rng)).toBe(s)
    }
    expect(rng).not.toHaveBeenCalled()
    const advance = { type: 'advance' } as const
    const toss = update(
      update(update(opening, { type: 'pick', seat: 0, turn: 1, number: pick! }, rng), advance, rng),
      advance,
      rng,
    )
    const live = update(toss, { type: 'role', seat: 0, role: 'Bat' }, rng)
    expect(live.game.picks[0]).toBeNull()
    const committed = live.game.picks[1]
    expect(balls).toContain(committed)
    rng.mockClear()
    for (const number of balls) {
      expect(update(live, { type: 'pick', seat: 0, turn: 2, number }, rng).game.picks[1]).toBe(
        committed,
      )
    }
    expect(rng).not.toHaveBeenCalled()
  },
)
it('easy covers all six equally sized ranges', () => {
  for (const n of balls) expect(decide('Easy', [first], () => (n - 0.5) / 6)).toBe(n)
})
it('medium recognizes a repeated shot and hard adapts to a final-ball chase', () => {
  const repeated = { ...first, score: 18, history: [1, 2, 3].map(() => resolve(0, [6, 1])) }
  const chase: Innings = { ...first, batter: 1, limit: 1, target: 6 }
  const random = seeded(957)
  let counters = 0,
    sixes = 0
  for (let j = 0; j < 500; j++) {
    counters += Number(decide('Medium', [repeated], random) === 6)
    sixes += Number(decide('Hard', [chase], random) === 6)
  }
  expect(counters).toBeGreaterThan(150)
  expect(sixes).toBeGreaterThan(350)
  expect(sixes).toBeLessThan(500)
})

it('hard treats six needed off seven differently from six needed on the last ball', () => {
  const history = Array.from({ length: 5 }, () => resolve(1, [1, 2]))
  const chase: Innings = { ...first, batter: 1, history, score: 10, target: 16 }
  const sample = (limit: number) => {
    const rng = seeded(321)
    return Array.from({ length: 500 }, () => decide('Hard', [{ ...chase, limit }], rng)).filter(
      (n) => n === 6,
    ).length
  }
  expect(sample(6)).toBeGreaterThan(350)
  expect(sample(12)).toBeLessThan(250)
})
