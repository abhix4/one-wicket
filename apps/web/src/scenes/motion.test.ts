import { describe, expect, it } from 'vitest'
import { trajectory, rest, step } from './motion'
import { ballGeometry, threadGeometry, stitchCount } from './geometry'
import { designFor, type BallValue } from './design'

describe('cricket ball', () => {
  it('loses height with each contact and comes to rest', () => {
    for (const hit of [0, 0.475, 0.7, 0.806, 1]) expect(trajectory(hit)).toBeCloseTo(0)
    expect(trajectory(0.2375)).toBeCloseTo(0.182)
    expect(trajectory(0.5875)).toBeCloseTo(0.041)
    expect(trajectory(0.753)).toBeCloseTo(0.009)
  })
  it('compresses when pressed and settles on release', () => {
    const model = rest(),
      pointer = { x: 0, y: 0 }
    const pressed = step(model, 0, 0.04, 0, true, pointer, 1, true)
    expect(pressed.scale).toBeLessThan(1)
    expect(pressed.lift).toBeGreaterThan(0)
    for (let i = 0; i < 90; i++) step(model, i * 17, 0.017, 0, false, pointer, 1, false)
    expect(model.scale).toBeCloseTo(1)
    expect(model.lift).toBeCloseTo(0)
  })
  it('makes six numbered designs with valid print centers', () => {
    for (const value of [1, 2, 3, 4, 5, 6] as BallValue[]) {
      const d = designFor(value)
      expect(d.value).toBe(value)
      expect(Math.hypot(...d.offset)).toBeLessThan(1)
    }
  })
  it('builds two indexed meshes with raised stitches', () => {
    const shell = ballGeometry(),
      thread = threadGeometry()
    shell.computeBoundingSphere()
    thread.computeBoundingSphere()
    expect(thread.getIndex()!.count).toBeGreaterThan(6 * stitchCount * 3)
    expect(shell.boundingSphere!.radius).toBeCloseTo(1)
    expect(thread.boundingSphere!.radius).toBeGreaterThan(shell.boundingSphere!.radius)
  })
})
