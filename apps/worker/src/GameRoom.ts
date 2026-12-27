import { DurableObject } from 'cloudflare:workers'
import { other, type Seat } from '@one-wicket/game-engine'
import { timing as t, type Player, type Update } from '@one-wicket/shared'
import {
  initial,
  view,
  schedule,
  closeRoom,
  finish,
  active,
  connect,
  disconnect,
  duePhase,
  seats,
  type Room,
} from './state'
import { command } from './commands'
import { decode, reject, send, upgrade, type Bindings, type SeatResult } from './common'

type SocketSeat = { seat: Seat; key: string }
const tag = (ws: WebSocket): SocketSeat => ws.deserializeAttachment()
const index = (r: Room, id: string) => seats.find((s) => r.players[s]?.id === id)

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
      if (r.status === 'CLOSED') ws.close(1000, 'Room closed')
    }
  }
  // All writes, including changes to locks, are synchronous SQLite KV writes.
  // Read through storage on every entry, including after hibernation.
  private current(now = Date.now()): Room | undefined {
    const r = this.kv.get<Room>('match')
    if (!r) return
    const live = this.ctx
      .getWebSockets()
      .filter((s) => s.readyState === WebSocket.OPEN)
      .map((s) => tag(s).key)
    for (const s of seats)
      if (r.sessions[s] && !live.includes(r.sessions[s]!)) {
        disconnect(r, s, now)
        this.publish(r, 'OPPONENT_DISCONNECTED')
      }
    const due = duePhase(r, now)
    if (due === 'PURGE') {
      this.kv.delete('match')
      this.ctx.waitUntil(this.ctx.storage.deleteAlarm())
      for (const ws of this.ctx.getWebSockets()) ws.close(4004, 'Expired')
      return
    }
    if (due) this.publish(r, due)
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
    const now = Date.now()
    const r = this.current(now)
    const player: Player = JSON.parse(req.headers.get('X-Guest')!)
    const seat = r && index(r, player.id)
    if (!r || seat === undefined || r.left[seat] || r.status === 'CLOSED')
      return new Response(null, { status: 403 })
    const key = crypto.randomUUID()
    const replaced = this.ctx.getWebSockets(String(seat))
    const event = connect(r, seat, key, now)
    for (const ws of replaced) ws.close(4001, 'Replaced')
    const response = upgrade(this.ctx, String(seat), { seat, key })
    this.publish(r, event)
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
    const now = Date.now()
    if (r.status === 'COMPLETE') schedule(r, t.retention, now)
    const event = active(r)
      ? finish(r, now, s, 'left')
      : r.status === 'WAITING' || r.left[other(s)]
        ? closeRoom(r, 'left', now)
        : 'REMATCH_DECLINED'
    this.publish(r, event)
    for (const ws of this.ctx.getWebSockets(String(s))) ws.close(1000, 'Left')
  }
  private disconnect(ws: WebSocket) {
    const r = this.current()
    const { seat, key } = tag(ws)
    if (!r || r.sessions[seat] !== key) return
    disconnect(r, seat, Date.now())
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
    const now = Date.now()
    const r = this.current(now)
    if (!r || r.sessions[s] !== key) return reject(ws, 'DENIED')
    if (
      e.type === 'LEAVE_MATCH' &&
      e.matchId === r.matchId &&
      !r.actions.some((a) => a.id === e.actionId)
    )
      return this.depart(r, s)
    const event =
      e.type === 'JOIN_ROOM' || e.type === 'REQUEST_STATE_SYNC'
        ? 'STATE_SYNC'
        : command(r, s, e, now)
    if (event === 'STALE') return reject(ws, event)
    if (event === 'STATE_SYNC') {
      send(ws, { type: event, serverTime: now, state: view(r, s), ack: e.actionId })
      return
    }
    this.publish(r, event, s, e.actionId)
  }
}
