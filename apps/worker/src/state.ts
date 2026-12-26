import { other, reset, transition, type Game, type Seat, type Ball } from '@one-wicket/game-engine'
import { timing as t, type Player, type Snapshot, type Update } from '@one-wicket/shared'
import { random } from './common'
export const seats = [0, 1] as const
type Two<T> = [T, T]
export interface Room extends Omit<Snapshot, 'game' | 'locked' | 'seat' | 'nextPhase'> {
  game: Game
  pausedAt?: number
  sessions: Two<string | null>
  missed: Two<number>
  spent: Two<number>
  away: Two<number | null>
  actions: string[]
  left: Two<boolean>
}
export function initial(code: string, a: Player, b?: Player): Room {
  const now = Date.now()
  return {
    code,
    players: [a, b ?? null],
    mode: b ? 'CASUAL' : 'FRIEND',
    status: 'WAITING',
    matchId: crypto.randomUUID(),
    deliveryId: crypto.randomUUID(),
    version: 0,
    game: reset(),
    ready: [false, false],
    sessions: [null, null],
    missed: [0, 0],
    automatic: [false, false],
    spent: [0, 0],
    away: [null, null],
    disconnects: [null, null],
    left: [false, false],
    startedAt: now,
    deadline: now + (b ? t.grace : t.invite),
    remaining: null,
    actions: [],
    notice: null,
    offer: null,
    forfeit: null,
  }
}
// Explicit allow-list. Never spread a Room into a response, even on state sync.
export function view(r: Room, seat: Seat): Snapshot {
  const {
    code,
    players,
    mode,
    status,
    matchId,
    deliveryId,
    version,
    ready,
    startedAt,
    deadline,
    disconnects,
    remaining,
    notice,
    offer,
    forfeit,
    automatic,
  } = r
  const { picks, ...game } = r.game
  const visible: [Ball | null, Ball | null] = [...picks]
  if (game.phase === 'PICK' || game.phase === 'LOCKED') visible[other(seat)] = null
  return {
    code,
    players,
    mode,
    status,
    matchId,
    deliveryId,
    version,
    ready,
    startedAt,
    deadline,
    disconnects,
    remaining,
    notice,
    offer,
    forfeit,
    automatic,
    nextPhase: ['RESULT', 'REVEAL'].includes(game.phase)
      ? transition(r.game, { type: 'advance' }).phase
      : null,
    seat,
    locked: [picks[0] !== null, picks[1] !== null],
    game: {
      ...game,
      picks: visible,
      innings: game.innings.map((i) => ({
        ...i,
        history: i.history.map((d) => ({ ...d, moves: [...d.moves] })),
      })),
      toss: game.toss ? { ...game.toss, moves: [...game.toss.moves] } : undefined,
    },
  }
}
export function schedule(r: Room, ms: number, at = Date.now()) {
  r.startedAt = at
  r.deadline = at + ms
}
export function closeRoom(r: Room, reason: Room['notice']): Update {
  r.status = 'CLOSED'
  r.notice = reason
  r.offer = null
  r.remaining = null
  r.disconnects = [null, null]
  r.game = reset()
  schedule(r, t.retention)
  return 'MATCH_ENDED'
}
export function finish(r: Room, loser?: Seat, reason: Room['forfeit'] = null): Update {
  if (loser !== undefined) {
    if (!r.sessions[other(loser)]) return closeRoom(r, 'abandoned')
    r.game = { ...r.game, phase: 'COMPLETE', winner: other(loser), picks: [null, null] }
  }
  r.status = 'COMPLETE'
  r.forfeit = reason
  r.remaining = null
  r.disconnects = [null, null]
  schedule(r, t.retention)
  return 'MATCH_ENDED'
}
export function start(r: Room, rematch = false): Update {
  if (rematch) {
    const fresh = initial(r.code, r.players[0], r.players[1]!)
    Object.assign(r, {
      ...fresh,
      mode: r.mode,
      version: r.version,
      sessions: r.sessions,
      ready: [true, true],
    })
  }
  r.status = 'STARTING'
  schedule(r, t.start)
  return rematch ? 'REMATCH_ACCEPTED' : 'MATCH_STARTING'
}
export function pick(r: Room): Update {
  r.deliveryId = crypto.randomUUID()
  r.automatic = [false, false]
  schedule(r, t.pick)
  return 'TURN_STARTED'
}
export function duePhase(r: Room): Update {
  const g = r.game
  if (r.status === 'WAITING') return closeRoom(r, r.players[1] ? 'left' : 'expired')
  if (r.status === 'STARTING') {
    r.status = 'PLAYING'
    schedule(r, t.call)
    return 'TOSS_STARTED'
  }
  if (r.status === 'COMPLETE') {
    r.offer = null
    r.notice = 'timeout'
    schedule(r, t.retention)
    return 'REMATCH_DECLINED'
  }
  if (g.phase === 'PICK' || g.phase === 'CALL' || g.phase === 'ROLE') {
    const missing = seats.filter((s) =>
      g.phase === 'PICK'
        ? g.picks[s] === null
        : g.phase === 'CALL'
          ? s === 0
          : s === g.toss?.winner,
    )
    const losses = missing.filter((s) => ++r.missed[s] >= 3)
    if (losses.length === 2) return closeRoom(r, 'abandoned')
    if (losses.length) return finish(r, losses[0], 'missed')
    if (g.phase === 'PICK') {
      for (const seat of missing) {
        r.game = transition(r.game, { type: 'pick', turn: g.turn, seat, number: random(6) + 1 })
        r.automatic[seat] = true
      }
      schedule(r, t.lock)
      return 'SELECTION_LOCKED'
    }
    if (g.phase === 'CALL')
      r.game = transition(g, { type: 'call', call: random(2) ? 'Odd' : 'Even' })
    else r.game = transition(g, { type: 'role', seat: g.toss!.winner, role: 'Bat' })
    pick(r)
    r.automatic[missing[0]] = true
    return g.phase === 'CALL' ? 'TURN_STARTED' : 'ROLE_ASSIGNED'
  }
  r.game = transition(g, { type: 'advance' })
  switch (r.game.phase) {
    case 'REVEAL':
      // Allow the same short presentation buffer at both clients.
      schedule(r, t.reveal, Date.now() + 160)
      return 'REVEAL_MOVES'
    case 'ROLE':
      schedule(r, t.role)
      return 'TOSS_RESULT'
    case 'RESULT': {
      const d = r.game.innings.at(-1)!.history.at(-1)!
      schedule(
        r,
        d.wicket ? 1400 : d.runs === 6 ? 1190 : d.runs === 4 ? 1020 : 820,
        Date.now() + 110,
      )
      return 'DELIVERY_RESULT'
    }
    case 'BREAK':
    case 'SUDDEN_DEATH':
      schedule(r, t.interval)
      return 'INNINGS_ENDED'
    case 'PICK':
      pick(r)
      return g.phase === 'RESULT' ? 'TURN_STARTED' : 'INNINGS_STARTED'
    case 'COMPLETE':
      return finish(r)
    default:
      throw new Error('Unexpected engine transition')
  }
}
