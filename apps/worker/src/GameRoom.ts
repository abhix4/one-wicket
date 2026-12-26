import { DurableObject } from 'cloudflare:workers'
import { other, transition, type Seat } from '@one-wicket/game-engine'
import { timing as t, type Player, type Update } from '@one-wicket/shared'
import {
  initial,
  view,
  schedule,
  closeRoom,
  finish,
  pick,
  start,
  duePhase,
  seats,
  type Room,
} from './state'
import { decode, reject, send, upgrade, type Bindings, type SeatResult } from './common'

type SocketSeat = { seat: Seat; key: string }
const tag = (ws: WebSocket): SocketSeat => ws.deserializeAttachment()
const index = (r: Room, id: string) => seats.find((s) => r.players[s]?.id === id)
const active = (r: Room) => r.status === 'STARTING' || r.status === 'PLAYING'

export class GameRoom extends DurableObject<Bindings> {
  private get kv() {
    return this.ctx.storage.kv
  }
  private arm(r: Room) {
    const times = [r.deadline, ...r.disconnects].filter((d): d is number => d !== null)
    if (times.length) this.ctx.waitUntil(this.ctx.storage.setAlarm(Math.min(...times)))
  }
  private publish(r: Room, event: Update, actor?: Seat, ack?: string) {
    r.version++
    this.kv.put('match', r)
    this.arm(r)
    for (const ws of this.ctx.getWebSockets()) {
      const { seat, key } = tag(ws)
      if (r.sessions[seat] !== key) continue
      const mine = seat === actor
      const type = event === 'SELECTION_LOCKED' && !mine ? 'OPPONENT_READY' : event
      send(ws, { type, state: view(r, seat), serverTime: Date.now(), ack: mine ? ack : undefined })
    }
  }
  private pause(r: Room, s: Seat, now: number) {
    r.sessions[s] = null
    if (r.status === 'WAITING') r.ready[s] = false
    if (!active(r)) return
    r.away[s] = now
    r.disconnects[s] = now + Math.min(t.grace, Math.max(0, t.budget - r.spent[s]))
    if (r.deadline !== null) {
      r.pausedAt = now
      r.remaining = Math.max(0, r.deadline - now)
      r.deadline = null
    }
  }
  // All writes, including changes to locks, are synchronous SQLite KV writes.
  // Read through storage on every entry, including after hibernation.
  private current(): Room | undefined {
    const r = this.kv.get<Room>('match')
    if (!r) return
    const now = Date.now()
    const live = this.ctx.getWebSockets().map((s) => tag(s).key)
    for (const s of seats)
      if (r.sessions[s] && !live.includes(r.sessions[s]!)) {
        this.pause(r, s, now)
        this.publish(r, 'OPPONENT_DISCONNECTED')
      }
    const expired = seats.find((s) => r.disconnects[s] !== null && r.disconnects[s]! <= now)
    if (expired !== undefined) this.publish(r, finish(r, expired, 'disconnect'))
    if (r.deadline !== null && r.deadline <= now) {
      if (r.status === 'CLOSED' || (r.status === 'COMPLETE' && r.offer === null)) {
        this.kv.delete('match')
        this.ctx.waitUntil(this.ctx.storage.deleteAlarm())
        for (const ws of this.ctx.getWebSockets()) ws.close(4004, 'Expired')
        return
      }
      this.publish(r, duePhase(r))
    }
    return r
  }
  alarm() {
    const r = this.current()
    if (r) this.arm(r)
  }
  create(code: string, host: Player, guest?: Player) {
    if (this.current() || host.id === guest?.id) return false
    this.publish(initial(code, host, guest), 'PLAYER_JOINED')
    return true
  }
  holds(id: string) {
    const r = this.current()
    if (!r || r.status === 'CLOSED') return false
    const seat = index(r, id)
    return seat !== undefined && !r.left[seat]
  }
  join(player: Player): SeatResult {
    const r = this.current()
    if (!r) return { error: 'MISSING' }
    if (r.status === 'CLOSED') return { error: r.notice === 'expired' ? 'EXPIRED' : 'LEFT' }
    const seat = index(r, player.id)
    if (seat !== undefined) return r.left[seat] ? { error: 'LEFT' } : { code: r.code }
    if (r.mode !== 'FRIEND' || r.players[1] || r.status !== 'WAITING') return { error: 'FULL' }
    r.players[1] = player
    schedule(r, t.grace)
    this.publish(r, 'PLAYER_JOINED')
    return { code: r.code }
  }
  fetch(req: Request) {
    const r = this.current()
    const player: Player = JSON.parse(req.headers.get('X-Guest')!)
    const seat = r && index(r, player.id)
    if (!r || seat === undefined || r.left[seat] || r.status === 'CLOSED')
      return new Response(null, { status: 403 })
    const key = crypto.randomUUID()
    const replaced = this.ctx.getWebSockets(String(seat))
    const back = r.away[seat] !== null
    r.sessions[seat] = key
    for (const ws of replaced) ws.close(4001, 'Replaced')
    if (back) {
      const pausedAt = r.pausedAt ?? Date.now()
      r.spent[seat] += Date.now() - r.away[seat]!
      r.away[seat] = r.disconnects[seat] = null
      if (!r.disconnects[other(seat)] && r.remaining !== null) {
        r.pausedAt = undefined
        r.deadline = Date.now() + r.remaining
        r.startedAt += Date.now() - pausedAt
        r.remaining = null
      }
    }
    const response = upgrade(this.ctx, String(seat), { seat, key })
    this.publish(r, back ? 'OPPONENT_RECONNECTED' : 'PLAYER_JOINED')
    return response
  }
  leave(id: string, matchId?: string) {
    const r = this.current()
    if (!r || r.status === 'CLOSED') return
    // An unacknowledged queue handoff may only cancel a waiting room.
    if (matchId === undefined ? r.status !== 'WAITING' : r.matchId !== matchId) return
    const s = index(r, id)
    if (s === undefined || r.left[s]) return
    this.depart(r, s)
  }
  private depart(r: Room, s: Seat) {
    r.left[s] = true
    r.sessions[s] = null
    r.offer = null
    r.notice = 'left'
    const event = active(r)
      ? finish(r, s, 'left')
      : r.status === 'WAITING' || r.left[other(s)]
        ? closeRoom(r, 'left')
        : 'REMATCH_DECLINED'
    this.publish(r, event)
    for (const ws of this.ctx.getWebSockets(String(s))) ws.close(1000, 'Left')
  }
  private disconnect(ws: WebSocket) {
    const r = this.current()
    const { seat, key } = tag(ws)
    if (!r || r.sessions[seat] !== key) return
    this.pause(r, seat, Date.now())
    this.publish(r, 'OPPONENT_DISCONNECTED')
  }
  webSocketClose(ws: WebSocket) {
    this.disconnect(ws)
    ws.close(1000, 'Closed')
  }
  webSocketError(ws: WebSocket) {
    this.disconnect(ws)
    ws.close(1011, 'Disconnected')
  }
  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const e = decode(raw)
    if (!e) return reject(ws)
    const { seat: s, key } = tag(ws)
    const r = this.current()
    if (!r || r.sessions[s] !== key) return reject(ws, 'DENIED')
    if (e.type === 'JOIN_ROOM' || e.type === 'REQUEST_STATE_SYNC') {
      send(ws, { type: 'STATE_SYNC', serverTime: Date.now(), state: view(r, s), ack: e.actionId })
      return
    }
    if (!('matchId' in e) || e.matchId !== r.matchId || r.actions.includes(e.actionId))
      return reject(ws, 'STALE')
    if (e.type === 'LEAVE_MATCH') return this.depart(r, s)
    const g = r.game
    let event: Update
    if (r.status === 'WAITING' && e.type === 'PLAYER_READY') {
      if (r.ready[s]) return
      r.ready[s] = true
      event = r.ready.every(Boolean) && r.sessions.every(Boolean) ? start(r) : 'PLAYER_READY'
    } else if (r.status === 'COMPLETE' && r.notice !== 'left') {
      if (e.type === 'REQUEST_REMATCH' && r.offer === null) {
        r.offer = s
        r.notice = null
        schedule(r, t.rematch)
        event = 'REMATCH_REQUESTED'
      } else if (r.offer === other(s) && e.type === 'DECLINE_REMATCH') {
        r.offer = null
        r.notice = 'declined'
        schedule(r, t.retention)
        event = 'REMATCH_DECLINED'
      } else if (
        r.offer === other(s) &&
        r.sessions[other(s)] &&
        (e.type === 'ACCEPT_REMATCH' || e.type === 'REQUEST_REMATCH')
      ) {
        event = start(r, true)
      } else return reject(ws)
    } else if (r.status === 'PLAYING' && r.deadline !== null && Date.now() < r.deadline) {
      if (e.type === 'CHOOSE_ODD_EVEN' && s === 0 && g.phase === 'CALL') {
        r.game = transition(g, { type: 'call', call: e.call })
        event = pick(r)
      } else if (e.type === 'CHOOSE_ROLE' && g.phase === 'ROLE' && g.toss?.winner === s) {
        r.game = transition(g, { type: 'role', seat: s, role: e.role })
        pick(r)
        event = 'ROLE_ASSIGNED'
      } else if (
        e.type === 'SELECT_NUMBER' &&
        e.deliveryId === r.deliveryId &&
        g.phase === 'PICK'
      ) {
        const changed = transition(g, { type: 'pick', seat: s, turn: g.turn, number: e.number })
        if (changed === g) return reject(ws, 'STALE')
        r.game = changed
        r.automatic[s] = false
        if (changed.phase === 'LOCKED') schedule(r, t.lock)
        event = 'SELECTION_LOCKED'
      } else return reject(ws, 'STALE')
      r.missed[s] = 0
    } else return reject(ws, 'STALE')
    r.actions = [...r.actions.slice(-127), e.actionId]
    this.publish(r, event, s, e.actionId)
  }
}
