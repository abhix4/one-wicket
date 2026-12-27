import { other, type Game, type Seat } from '@one-wicket/game-engine'

export interface Mark {
  x: number
  y: number
  size: number
}
export type Layout = {
  origin: Mark
  pads: [Mark, Mark]
  wickets: [Mark, Mark]
  width: number
  height: number
}
export interface Pose extends Mark {
  spin: number
  flip: number
  lift: number
  squash: number
  hidden: boolean
  visible: boolean
  trail: boolean
}
const unit = (n: number) => Math.max(0, Math.min(n, 1))
const lerp = (a: number, b: number, p: number) => a + (b - a) * p
const ease = (p: number) => 1 - (1 - p) ** 3
const arc = (p: number) => 4 * p * (1 - p)
export function poseAt(
  game: Game,
  seat: Seat,
  layout: Layout,
  time: number,
  lag: number,
  reduced: boolean,
): Pose {
  const pad = layout.pads[seat]
  const pose: Pose = {
    ...pad,
    spin: 0,
    flip: 0,
    lift: 0,
    squash: 0,
    visible: true,
    hidden: false,
    trail: false,
  }
  if (game.phase === 'LOCKED') {
    const wait = seat ? lag + 42 : 0
    if (time < wait && !reduced) pose.visible = false
    const from = seat
      ? { x: pad.x + pad.size * 0.45, y: -pad.size * 0.55, size: pad.size * 0.7 }
      : layout.origin
    const elapsed = time - wait
    const p = reduced ? 1 : unit((elapsed - 45) / 305)
    pose.x = lerp(from.x, pad.x, ease(p))
    pose.y = lerp(from.y, pad.y, ease(p))
    pose.size = lerp(from.size, pad.size, ease(p))
    pose.flip = seat ? Math.PI : ease(p) * Math.PI
    pose.spin = (seat ? -1 : 1) * Math.PI * Math.sin(Math.PI * p) * (seat ? 0.9 : 0.35)
    if (!reduced) {
      const dip = arc(unit(elapsed / 52))
      const landing = arc(unit((elapsed - 328) / 66))
      const bounce = arc(unit((elapsed - 377) / 82))
      pose.squash = dip * 0.08 + landing * 0.12
      pose.lift = pad.size * (arc(p) * 0.25 + bounce * 0.048 - pose.squash / 2)
    }
    pose.hidden = !!seat || p > 0.17
  }
  if (game.phase === 'REVEAL' && !reduced) {
    const p = unit(time / 310)
    const rotation = (1 - p * p * (3 - 2 * p)) * Math.PI
    pose.flip = seat ? rotation : -rotation
    pose.spin = (seat ? 1 : -1) * 0.25 * Math.sin(Math.PI * p)
    pose.hidden = p < 0.51
    pose.squash = 0.08 * arc(unit((time - 262) / 48))
    pose.lift = pad.size * (0.094 * arc(p) - pose.squash / 2)
  }
  if (game.phase !== 'RESULT' || reduced) return pose
  const i = game.innings.at(-1)!,
    d = i.history.at(-1)!
  const sign = seat === 0 ? 1 : -1
  if (d.wicket) {
    if (seat !== i.batter) {
      // Accelerate to the near side of the batter's stumps, then rebound.
      const wicket = layout.wickets[other(seat)]
      const impact = wicket.x - sign * (wicket.size * 0.28 + pad.size * 0.32)
      const travel = unit((time - 65) / 255) ** 2
      const after = unit((time - 320) / 505)
      pose.x = lerp(pad.x, impact, travel) - sign * pad.size * 0.35 * ease(after)
      pose.y = lerp(pad.y, wicket.y, travel) + after * pad.size * 0.79
      pose.lift = pad.size * (0.08 * arc(travel) + 0.3 * arc(after))
      pose.spin = sign * (travel * 7 - after * 3)
      pose.flip = travel * 3 - after
      pose.size *= 1 - travel * 0.28 - after * 0.18
    } else {
      const p = ease(unit((time - 80) / 220))
      pose.y += p * pad.size * 0.64
      pose.spin = -sign * p * 1.8
      pose.size *= 1 - p * 0.43
    }
  } else if (seat === i.batter) {
    const six = d.runs === 6,
      four = d.runs === 4
    const p = unit(time / (six ? 830 : four ? 550 : 660))
    const progress = six || four ? p : ease(p)
    const end =
      six || four ? (seat ? -pad.size : layout.width + pad.size) : pad.x + sign * pad.size * 0.76
    pose.x = lerp(pad.x, end, progress)
    pose.y += Math.min(layout.height * 0.134, pad.size * 1.04) * progress
    pose.lift = six
      ? arc(p) * Math.min(layout.height * (layout.width < 700 ? 0.212 : 0.27), pad.size * 2.05)
      : 0.045 * pad.size * arc(p)
    pose.size *= six ? 1 + arc(p) * 0.32 - p * 0.28 : 1 - progress * 0.41
    pose.spin = sign * progress * (six ? 7 : four ? 15 : 4)
    pose.flip = progress * (four ? 8 : 3.3)
    pose.trail = (six || four) && p > 0.04 && p < 0.96
  } else {
    const p = ease(unit(time / 370))
    pose.x -= sign * p * pad.size * 0.48
    pose.size *= 1 - p * 0.52
    pose.y -= pad.size * 0.42 * p
    pose.spin = sign * 0.32 * p
  }
  return pose
}
