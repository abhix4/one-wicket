import { DurableObject } from 'cloudflare:workers'
import { quickPlay, validFormat, type Format } from '@one-wicket/game-engine'
import type { Player, Profile } from '@one-wicket/shared'
import {
  decode,
  random,
  reject,
  roomFor,
  send,
  upgrade,
  type Bindings,
  type SeatResult,
} from './common'
type Guest = { player: Player; expires: number }
type Entry = {
  player: Player
  joined: number | null
  created: number
  assigned?: string
  format?: Format
  recent?: string[]
}
type Reservation = { format: Format } | { code: string; seriesId?: string }
function queueKey(f: Format = quickPlay()) {
  // Casual schedules are validated as uniform on entry.
  return [f.matches, f.finish, f.overs[0]].join('/')
}
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const names = [
  'SilentSix',
  'YorkerKing',
  'GullyLegend',
  'LastWicket',
  'CoverDrive',
  'Googly',
  'FineLeg',
  'HitForSix',
]
const guestKey = (token: string) => 'guest:' + token
const owner = (id: string) => 'active:' + id
function entry(ws: WebSocket): Entry {
  return ws.deserializeAttachment()
}
export class Matchmaker extends DurableObject<Bindings> {
  private get kv() {
    return this.ctx.storage.kv
  }
  private limit(key: string, max: number) {
    const now = Date.now(),
      prior = this.kv.get<{ until: number; n: number }>('rate:' + key)
    const bucket = prior && prior.until > now ? prior : { until: now + 60000, n: 0 }
    if (bucket.n >= max) return false
    bucket.n++
    this.kv.put('rate:' + key, bucket)
    this.schedule()
    return true
  }
  private schedule(at = Date.now() + 60000) {
    const pending = this.kv.get<number>('sweep')
    if (pending && pending <= at) return
    this.kv.put('sweep', at)
    this.ctx.waitUntil(this.ctx.storage.setAlarm(at))
  }
  private read(token?: string) {
    if (!token || token.length !== 36) return
    const guest = this.kv.get<Guest>(guestKey(token))
    return guest && guest.expires > Date.now() ? guest : undefined
  }
  verify(token?: string) {
    return this.read(token)?.player
  }
  edit(token: string, profile: Profile) {
    const guest = this.read(token)
    if (!guest) return
    guest.player = { ...profile, id: guest.player.id }
    this.kv.put(guestKey(token), guest)
    return guest.player
  }
  async session(previous: string | undefined, ip: string) {
    const old = this.read(previous)
    if (old)
      return { token: previous!, player: old.player, active: await this.active(old.player.id) }
    if (!this.limit('guest:' + ip, 90)) return
    const token = crypto.randomUUID()
    const player: Player = {
      id: crypto.randomUUID(),
      name: names[random(names.length)] + random(100),
      avatar: 'player',
    }
    const expires = Date.now() + 86400000
    this.kv.put(guestKey(token), { player, expires })
    this.kv.put('expiry:' + expires + ':' + token, player.id)
    return { token, player, active: null }
  }
  private async active(id: string) {
    const code = this.kv.get<string>(owner(id))
    if (!code) return null
    if (await roomFor(this.env, code).holds(id)) return code
    if (this.kv.get(owner(id)) === code) this.kv.delete(owner(id))
    return null
  }
  private async create(format: Format, a: Player, b?: Player): Promise<SeatResult> {
    for (let i = 0; i < 5; i++) {
      const code = Array.from({ length: 8 }, () => alphabet[random(32)]).join('')
      if (await roomFor(this.env, code).create(code, a, b, format)) return { code }
    }
    return { error: 'UNAVAILABLE' }
  }
  private allowed(id: string, ip: string) {
    return this.limit('join:' + ip, 100) && this.limit('try:' + id, 20)
  }
  async preview(id: string, ip: string, code: string) {
    if (!this.allowed(id, ip)) return { error: 'RATE' as const }
    return roomFor(this.env, code).preview(id)
  }
  // Serialize both admission paths, including the room reservation RPC.
  // GameRoom never calls back into this object while an admission is pending.
  reserve(player: Player, ip: string, request: Reservation): Promise<SeatResult> {
    return this.ctx.blockConcurrencyWhile(async () => {
      if (!this.allowed(player.id, ip)) return { error: 'RATE' }
      if (this.waiting().some((s) => entry(s).player.id === player.id))
        return { error: 'DUPLICATE' }
      const existing = await this.active(player.id)
      if (existing && (!('code' in request) || request.code !== existing)) return { error: 'BUSY' }
      const result =
        'code' in request
          ? await roomFor(this.env, request.code).join(player, request.seriesId)
          : await this.create(request.format, player)
      if ('code' in result) this.kv.put(owner(player.id), result.code)
      return result
    })
  }
  fetch(request: Request) {
    const player = JSON.parse(request.headers.get('X-Guest')!) as Player
    this.schedule()
    return upgrade(this.ctx, player.id, { player, created: Date.now(), joined: null })
  }
  private waiting() {
    return this.ctx
      .getWebSockets()
      .filter((s) => s.readyState === WebSocket.OPEN && entry(s).joined !== null)
      .sort((a, b) => entry(a).joined! - entry(b).joined!)
  }
  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const e = decode(raw)
    if (!e || (e.type !== 'JOIN_QUEUE' && e.type !== 'LEAVE_QUEUE')) return reject(ws)
    const format = e.type === 'JOIN_QUEUE' ? (e.format ?? quickPlay()) : null
    if (format && !validFormat(format, true)) return reject(ws)
    const intent = format ? queueKey(format) : 'leave'
    return this.ctx.blockConcurrencyWhile(async () => {
      const me = entry(ws)
      // A delayed duplicate cancel must not remove a later ticket. Report the
      // current assignment on a retry without mutating the queue again.
      const previous = me.recent?.find((s) => s.startsWith(e.actionId))
      const decision = e.actionId + ':' + intent
      if (previous) {
        // Pre-format tickets persisted only the action ID.
        if (previous !== decision && previous !== e.actionId) return reject(ws, 'STALE')
        if (me.assigned) return send(ws, { type: 'MATCH_FOUND', code: me.assigned })
        if (me.joined !== null) return send(ws, { type: 'QUEUE_JOINED', since: me.joined })
        return send(ws, { type: 'QUEUE_LEFT' })
      }
      me.recent = [...(me.recent ?? []).slice(-15), decision]
      if (!format) {
        if (me.assigned) await roomFor(this.env, me.assigned).leave(me.player.id)
        delete me.assigned
        me.joined = null
        ws.serializeAttachment(me)
        this.schedule()
        send(ws, { type: 'QUEUE_LEFT' })
        return
      }
      const queue = this.waiting()
      if (
        me.assigned ||
        me.joined !== null ||
        queue.some((s) => entry(s).player.id === me.player.id)
      )
        return reject(ws, 'DUPLICATE')
      if (await this.active(me.player.id)) return reject(ws, 'BUSY')
      if (ws.readyState !== WebSocket.OPEN) return
      me.joined = Date.now()
      me.format = format
      ws.serializeAttachment(me)
      send(ws, { type: 'QUEUE_JOINED', since: me.joined })
      const first = queue.find(
        (s) => s.readyState === WebSocket.OPEN && queueKey(entry(s).format) === intent,
      )
      if (!first) return
      const peer = entry(first)
      const result = await this.create(format, peer.player, me.player)
      if ('error' in result) {
        me.joined = null
        ws.serializeAttachment(me)
        return reject(ws, result.error)
      }
      // Creating a room crosses an object boundary. If a socket disappeared
      // during that await, retain the surviving player's original queue time.
      if (first.readyState !== WebSocket.OPEN || ws.readyState !== WebSocket.OPEN) {
        const absent = first.readyState !== WebSocket.OPEN ? peer : me
        await roomFor(this.env, result.code).leave(absent.player.id)
        return
      }
      this.schedule()
      for (const socket of [first, ws]) {
        const ticket = entry(socket)
        ticket.joined = null
        ticket.assigned = result.code
        this.kv.put(owner(ticket.player.id), result.code)
        socket.serializeAttachment(ticket)
        send(socket, { type: 'MATCH_FOUND', code: result.code })
      }
    })
  }
  webSocketClose(ws: WebSocket) {
    ws.close(1000, 'Closed')
  }
  webSocketError(ws: WebSocket) {
    ws.close(1011, 'Disconnected')
  }
  alarm() {
    const now = Date.now()
    this.kv.delete('sweep')
    // Expirations sort in timestamp order. Skip all future sessions.
    for (const [key, id] of this.kv.list<string>({ prefix: 'expiry:' })) {
      const [, stamp, token] = key.split(':')
      if (Number(stamp) > now) {
        this.schedule(Number(stamp))
        break
      }
      this.kv.delete(key)
      this.kv.delete(guestKey(token))
      this.kv.delete(owner(id))
      for (const socket of this.ctx.getWebSockets(id)) socket.close(4003, 'Session expired')
    }
    for (const [key, b] of this.kv.list<{ until: number }>({ prefix: 'rate:' })) {
      if (b.until <= now) this.kv.delete(key)
      else this.schedule(b.until)
    }
    for (const ws of this.ctx.getWebSockets()) {
      const m = entry(ws)
      if (m.joined === null && now - m.created >= 60000) ws.close(1000, 'Idle')
      else if (m.joined === null) this.schedule(m.created + 60000)
    }
  }
}
