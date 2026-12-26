import {
  balls,
  needed,
  remaining,
  type Ball,
  type Game,
  type Innings,
} from '@one-wicket/game-engine'
export type Difficulty = 'Easy' | 'Medium' | 'Hard'
export type Random = () => number

// Intentionally no access to Game.picks. History contains only completed deliveries.
export function decide(level: Difficulty, innings: Game['innings'], random: Random): Ball {
  const current = innings.at(-1)
  const uniform = () => balls[Math.floor(random() * 6)]
  if (!current || level === 'Easy') return uniform()
  const batting = current.batter === 1
  const history = innings
    .filter((i) => i.batter === current.batter)
    .flatMap((i) => i.history.map((d) => d.moves[0]))
  const last = history.at(-1)
  const frequencies = balls.map((n) => history.reduce((acc, x) => acc * 0.8 + Number(x === n), 0))
  const hard = level === 'Hard'
  if (hard && random() < 0.12) return uniform()
  const weights = balls.map((n, i) => {
    const frequent = frequencies[i] + (last === n ? 0.7 : 0)
    if (!hard) return batting ? (1 + n * 0.09) / (1 + 0.46 * frequent) : 1 + 0.77 * frequent
    // Learn what follows the last number, as well as consecutive and alternating picks.
    const following = history.filter((x, j) => j > 0 && x === n && history[j - 1] === last).length
    const likelihood = frequent + following * 1.6
    const value = pressure(n, current)
    return batting
      ? (value * (1 + n * 0.33)) / (1 + likelihood * 1.9)
      : value * (1 + likelihood * 2.35)
  })
  let roll = random() * weights.reduce((a, b) => a + b, 0)
  return balls.find((_, i) => (roll -= weights[i]) < 0) ?? 6
}
function pressure(n: Ball, current: Innings) {
  const left = remaining(current)
  const runs = needed(current)
  if (runs === null) return n >= 4 ? (current.score < 4 * (current.limit - left) ? 2 : 1.35) : 1
  if (n >= runs) return 3.5
  if (n < runs - 6 * (left - 1)) return 0.06
  return n >= runs / left ? 2.3 : 0.7
}
