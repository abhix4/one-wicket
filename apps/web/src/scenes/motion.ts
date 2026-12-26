export interface BallMotion {
  x: number
  y: number
  lift: number
  roll: number
  scale: number
}
export function trajectory(seconds: number) {
  // Piecewise parabolas. Each impact retains less vertical velocity.
  let t = seconds
  for (const [duration, height] of [
    [0.475, 0.182],
    [0.225, 0.041],
    [0.106, 0.009],
  ]) {
    if (t < duration) {
      const part = t / duration
      return 4 * height * part * (1 - part)
    }
    t -= duration
  }
  return 0
}
export function rest() {
  return { x: 0, y: 0, lift: 0, roll: 0, scale: 1 }
}
export function step(
  motion: BallMotion,
  time: number,
  dt: number,
  index: number,
  hover: boolean,
  pointer: { x: number; y: number },
  bounce: number,
  pressed: boolean,
) {
  const k = 1 - Math.exp(-dt * 11)
  const idle = time * 0.00078 + index * 2
  motion.x += (pointer.y * 0.052 + Math.sin(idle) * 0.012 - motion.x) * k
  motion.y += (pointer.x * 0.081 + Math.cos(idle) * 0.012 + (hover ? 0.102 : 0) - motion.y) * k
  const roll = bounce < 1 ? Math.sin(bounce * Math.PI * 2) * Math.exp(-3 * bounce) * 0.62 : 0
  motion.roll += ((hover ? -0.09 : 0) + roll - motion.roll) * k
  motion.lift += ((hover ? 0.033 : 0) - motion.lift) * k
  motion.scale += ((pressed ? 0.955 : 1) - motion.scale) * k
  return { ...motion, lift: motion.lift + trajectory(bounce) }
}
