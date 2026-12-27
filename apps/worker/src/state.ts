import {
  concede,
  createSeries,
  nextMatch,
  other,
  recordResult,
  replaySeries,
  reset,
  transition,
  type Game,
  type Seat,
  type Ball,
} from '@one-wicket/game-engine'
import { timing as t, type Player, type Snapshot, type Update } from '@one-wicket/shared'
import { random } from './common'
export const seats = [0, 1] as const
type Two<T> = [T, T]
export interface Room extends Omit<
  Snapshot,
  'game' | 'pauseLeft' | 'locked' | 'seat' | 'nextPhase'
> {
  game: Game
  pausedAt?: number
  sessions: Two<string | null>
  missed: Two<number>
  spent: Two<number>
  away: Two<number | null>
  actions: { id: string; seat: Seat; intent: string }[]
  left: Two<boolean>
}
export function initial(
  code: string,
  a: Player,
  b?: Player,
  now = Date.now(),
  series = createSeries(),
): Room {
  return {
    code,
    players: [a, b ?? null],
    mode: b ? 'CASUAL' : 'FRIEND',
    status: 'WAITING',
    series,
    matchId: series.matchId,
    deliveryId: crypto.randomUUID(),
    version: 0,
    game: reset(series.format.overs[series.index]),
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

// Migrate an existing one-over room once, preserving the current match and
// delivery IDs so an already-acknowledged lock can still be recovered.
export function restoreQuickPlay(r: Room) {
  const series = createSeries(undefined, undefined, r.matchId)
  r.series =
    r.forfeit && r.game.winner !== undefined
      ? concede(series, other(r.game.winner))
      : recordResult(series, r.matchId, r.game)
}
export function agrees(r: Room, seriesId?: string) {
  const { matches, overs } = r.series.format
  return seriesId === undefined ? matches === 1 && overs[0] === 1 : r.series.id === seriesId
}
// Explicit allow-list. Never spread a Room into a response, even on state sync.
export function view(r: Room, seat: Seat): Snapshot {
  const {
    code,
    players,
    mode,
    status,
    series,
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
    series,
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
    pauseLeft: [budget(r, 0), budget(r, 1)],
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
function budget(r: Room, seat: Seat) {
  return Math.max(0, t.budget - r.spent[seat])
}
function clearPause(r: Room) {
  r.pausedAt = undefined
  r.remaining = null
  r.disconnects = [null, null]
  r.away = [null, null]
}
export function between(r: Room) {
  return r.status === 'COMPLETE' && r.series.winner === null
}
export function active(r: Room) {
  return r.status === 'STARTING' || r.status === 'PLAYING' || between(r)
}
export function disconnect(r: Room, seat: Seat, now: number) {
  r.sessions[seat] = null
  if (r.status === 'WAITING') r.ready[seat] = false
  if (!active(r)) return
  r.away[seat] = now
  r.disconnects[seat] = now + Math.min(t.grace, budget(r, seat))
  // Overlapping absences share one paused clock. Charge each guest only
  // for their own time away and resume when the last guest returns.
  if (r.remaining === null) {
    r.pausedAt = now
    r.remaining = r.deadline === null ? 0 : Math.max(0, r.deadline - now)
    r.deadline = null
  }
}
export function connect(r: Room, seat: Seat, key: string, now: number): Update {
  r.sessions[seat] = key
  const away = r.away[seat]
  if (away === null) return 'PLAYER_JOINED'
  r.spent[seat] += Math.max(0, now - away)
  r.away[seat] = r.disconnects[seat] = null
  if (r.disconnects[other(seat)] === null && r.remaining !== null) {
    r.deadline = between(r) ? null : now + r.remaining
    r.startedAt += now - (r.pausedAt ?? now)
    clearPause(r)
    if (between(r) && r.ready.every(Boolean) && r.sessions.every(Boolean)) return start(r, now)
  }
  return 'OPPONENT_RECONNECTED'
}
export function closeRoom(r: Room, reason: Room['notice'], now: number): Update {
  r.status = 'CLOSED'
  r.notice = reason
  r.offer = null
  clearPause(r)
  r.game = reset(r.series.format.overs[r.series.index])
  if (r.left.every(Boolean) && r.series.conceded !== null) {
    r.series = { ...r.series, winner: null, conceded: null }
    r.forfeit = null
  }
  schedule(r, t.retention, now)
  return 'MATCH_ENDED'
}
export function finish(r: Room, now: number, loser?: Seat, reason: Room['forfeit'] = null): Update {
  // A scored final delivery is already public. A departure during its short
  // presentation must not erase that result or turn a win into a forfeit.
  if (r.game.phase === 'RESULT') {
    const settled = transition(r.game, { type: 'advance' })
    if (settled.phase === 'COMPLETE') r.game = settled
  }
  if (r.game.phase === 'COMPLETE') r.series = recordResult(r.series, r.matchId, r.game)
  if (loser !== undefined) {
    if (!r.sessions[other(loser)]) return closeRoom(r, 'abandoned', now)
    if (r.series.winner === null) {
      r.series = concede(r.series, loser)
      if (r.game.phase !== 'COMPLETE')
        r.game = { ...r.game, phase: 'COMPLETE', winner: other(loser), picks: [null, null] }
    }
  }
  r.status = 'COMPLETE'
  r.ready = [false, false]
  r.forfeit = r.series.conceded === null ? null : reason
  clearPause(r)
  if (between(r)) {
    r.startedAt = now
    r.deadline = null
  } else schedule(r, t.retention, now)
  return 'MATCH_ENDED'
}
export function start(r: Room, now: number): Update {
  const rematch = r.status === 'COMPLETE' && r.series.winner !== null
  if (r.status === 'COMPLETE') {
    const series = rematch ? replaySeries(r.series) : nextMatch(r.series, r.matchId)
    const fresh = initial(r.code, r.players[0], r.players[1]!, now, series)
    Object.assign(r, {
      ...fresh,
      mode: r.mode,
      version: r.version,
      sessions: r.sessions,
      ready: [true, true],
    })
  }
  r.status = 'STARTING'
  schedule(r, t.start, now)
  return rematch ? 'REMATCH_ACCEPTED' : 'MATCH_STARTING'
}
export function pick(r: Room, now: number): Update {
  r.deliveryId = crypto.randomUUID()
  r.automatic = [false, false]
  schedule(r, t.pick, now)
  return 'TURN_STARTED'
}
// Alarms and messages use this same timestamp check. A repeated alarm cannot
// advance a newly scheduled phase, and a pick at the deadline is too late.
export function duePhase(r: Room, now: number, draw = random): Update | 'PURGE' | undefined {
  const expired = seats.find((s) => r.disconnects[s] !== null && r.disconnects[s]! <= now)
  if (expired !== undefined) return finish(r, now, expired, 'disconnect')
  if (r.deadline === null || r.deadline > now) return
  if (r.status === 'CLOSED' || (r.status === 'COMPLETE' && r.offer === null)) return 'PURGE'
  const g = r.game
  if (r.status === 'WAITING') return closeRoom(r, r.players[1] ? 'left' : 'expired', now)
  if (r.status === 'STARTING') {
    r.status = 'PLAYING'
    schedule(r, t.call, now)
    return 'TOSS_STARTED'
  }
  if (r.status === 'COMPLETE') {
    r.offer = null
    r.notice = 'timeout'
    schedule(r, t.retention, now)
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
    if (losses.length === 2) return closeRoom(r, 'abandoned', now)
    if (losses.length) return finish(r, now, losses[0], 'missed')
    if (g.phase === 'PICK') {
      for (const seat of missing) {
        r.game = transition(r.game, { type: 'pick', turn: g.turn, seat, number: draw(6) + 1 })
        r.automatic[seat] = true
      }
      schedule(r, t.lock, now)
      return 'SELECTION_LOCKED'
    }
    if (g.phase === 'CALL') r.game = transition(g, { type: 'call', call: draw(2) ? 'Odd' : 'Even' })
    else r.game = transition(g, { type: 'role', seat: g.toss!.winner, role: 'Bat' })
    pick(r, now)
    r.automatic[missing[0]] = true
    return g.phase === 'CALL' ? 'TURN_STARTED' : 'ROLE_ASSIGNED'
  }
  r.game = transition(g, { type: 'advance' })
  switch (r.game.phase) {
    case 'REVEAL':
      // Allow the same short presentation buffer at both clients.
      schedule(r, t.reveal, now + 160)
      return 'REVEAL_MOVES'
    case 'ROLE':
      schedule(r, t.role, now)
      return 'TOSS_RESULT'
    case 'RESULT': {
      const d = r.game.innings.at(-1)!.history.at(-1)!
      schedule(r, d.wicket ? 1400 : d.runs === 6 ? 1190 : d.runs === 4 ? 1020 : 820, now + 110)
      return 'DELIVERY_RESULT'
    }
    case 'BREAK':
    case 'SUDDEN_DEATH':
      schedule(r, t.interval, now)
      return 'INNINGS_ENDED'
    case 'PICK':
      pick(r, now)
      return g.phase === 'RESULT' ? 'TURN_STARTED' : 'INNINGS_STARTED'
    case 'COMPLETE':
      return finish(r, now)
    default:
      throw new Error('Unexpected engine transition')
  }
}
