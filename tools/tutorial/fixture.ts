import {
  quickPlay,
  reset,
  transition,
  type Game,
  type Pair,
} from '../../packages/game-engine/src/index'

// Script pairs are [batter, bowler]. The engine keeps seats fixed at [you, Mira].
const first: Pair[] = [
  [4, 2],
  [6, 1],
  [3, 5],
  [2, 2],
]
const second: Pair[] = [
  [1, 3],
  [3, 5],
  [2, 1],
  [3, 4],
  [1, 6],
  [4, 6],
]

export function recording() {
  const format = quickPlay()
  if (format.matches !== 1 || format.overs[0] !== 1)
    throw new Error('Four to win needs a single one-over match')
  let game = transition(reset(format.overs[0]), { type: 'call', call: 'Odd' })
  const next = () => transition(game, { type: 'advance' })
  function delivery([bat, bowl]: Pair) {
    const pick = game
    const swapped = pick.innings.at(-1)?.batter === 1
    game = transition(game, {
      type: 'pick',
      seat: 0,
      number: swapped ? bowl : bat,
      turn: game.turn,
    })
    const locked: Game = transition(game, {
      type: 'pick',
      seat: 1,
      number: swapped ? bat : bowl,
      turn: game.turn,
    })
    const reveal = transition(locked, { type: 'advance' })
    const result = transition(reveal, { type: 'advance' })
    game = result
    if (result.phase === 'RESULT') game = next()
    return { pick, locked, reveal, result }
  }
  const toss = delivery([4, 3])
  game = transition(game, { type: 'role', seat: 0, role: 'Bowl' })
  const mira = first.map(delivery)
  const interval = game
  game = next()
  const chase = second.map(delivery)
  return { format, toss, mira, interval, chase, final: game }
}
