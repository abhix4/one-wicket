import { it, expect, afterEach } from 'vitest'
import { env, exports } from 'cloudflare:workers'
import {
  reset,
  runInDurableObject,
  runDurableObjectAlarm,
  evictDurableObject,
} from 'cloudflare:test'
import {
  serverEvent,
  type ServerEvent,
  type ClientEvent,
  type Snapshot,
  type Player,
} from '@one-wicket/shared'
import { directory, roomFor, type Bindings } from '../src/common'
import type { Room } from '../src/state'
declare global {
  namespace Cloudflare {
    interface Env extends Bindings {}
    interface GlobalProps {
      mainModule: typeof import('../src/index')
    }
  }
}
const sockets: WebSocket[] = []
afterEach(async () => {
  for (const s of sockets.splice(0)) s.close()
  await reset()
})
const origin = 'https://onewicket.test'
function api(path: string, cookie = '', method = 'POST', data?: unknown) {
  return exports.default.fetch(origin + '/api/' + path, {
    method,
    headers: { cookie, origin, 'content-type': 'application/json' },
    body: JSON.stringify(data),
  })
}
async function guest() {
  const res = await api('guest')
  expect(res.status).toBe(200)
  const cookie = res.headers.get('set-cookie')!.split(';')[0]
  const { player } = await res.json<{ player: Player }>()
  const post = async (path: string) =>
    (await api(path, cookie)).json<{ code: string; error?: string }>()
  return { cookie, player, post, connect: (channel: string) => connect(channel, cookie) }
}
async function connect(channel: string, cookie: string) {
  const res = await exports.default.fetch(origin + '/api/ws/' + channel, {
    headers: { origin, Upgrade: 'websocket', cookie },
  })
  const ws = res.webSocket!
  expect(res.status).toBe(101)
  sockets.push(ws)
  const messages: ServerEvent[] = []
  ws.addEventListener('message', (e) => {
    messages.push(serverEvent.parse(JSON.parse(String(e.data))))
  })
  ws.accept()
  async function receive(type: ServerEvent['type']) {
    for (let i = 0; i < 150; i++) {
      const msg = messages.shift()
      if (msg?.type === type) return msg
      if (!msg) await new Promise((resolve) => setTimeout(resolve, 10))
    }
    throw new Error('Missing ' + type)
  }
  async function state(type: ServerEvent['type']) {
    const msg = await receive(type)
    if (!('state' in msg)) throw Error(type)
    return msg.state
  }
  function send(type: ClientEvent['type'], m?: Snapshot, body: object = {}) {
    const data = {
      type,
      actionId: crypto.randomUUID(),
      ...(m ? { matchId: m.matchId } : {}),
      ...body,
    }
    ws.send(JSON.stringify(data))
    return data
  }
  await receive('CONNECTED')
  return { ws, send, receive, state, messages }
}
async function due(
  code: string,
  change: (r: Room) => void = (r) => {
    r.deadline = Date.now() - 1
  },
) {
  const stub = roomFor(env, code)
  await runInDurableObject(stub, (_o, ctx) => {
    const r = ctx.storage.kv.get<Room>('match')!
    change(r)
    ctx.storage.kv.put('match', r)
  })
  await runDurableObjectAlarm(stub)
}
async function pair() {
  const host = await guest(),
    visitor = await guest()
  const { code } = await host.post('rooms')
  expect(code).toHaveLength(8)
  const a = await host.connect(code)
  const r = await a.state('PLAYER_JOINED')
  a.send('PLAYER_READY', r)
  await a.state('PLAYER_READY')
  expect(await visitor.post('rooms/' + code + '/join')).toEqual({ code })
  const b = await visitor.connect(code)
  b.send('PLAYER_READY', await b.state('PLAYER_JOINED'))
  await b.state('MATCH_STARTING')
  await due(code)
  const opening = await a.state('TOSS_STARTED')
  expect(opening.game).toEqual((await b.state('TOSS_STARTED')).game)
  return { host, visitor, code, a, b, opening }
}
it('protects locked picks across hibernation, reconnect and duplicate actions', async () => {
  const { a, b, code, visitor, opening } = await pair()
  a.send('CHOOSE_ODD_EVEN', opening, { call: 'Even' })
  const g = await a.state('TURN_STARTED')
  const action = a.send('SELECT_NUMBER', g, { number: 6, deliveryId: g.deliveryId })
  const lock = await a.state('SELECTION_LOCKED')
  expect(lock.game.picks).toEqual([6, null])
  expect((await b.state('OPPONENT_READY')).game.picks).toEqual([null, null])
  a.ws.send(JSON.stringify(action))
  expect(await a.receive('STATE_SYNC')).toMatchObject({ ack: action.actionId, state: lock })
  a.ws.send(JSON.stringify({ ...action, number: 1 }))
  expect(await a.receive('ERROR')).toMatchObject({ error: 'STALE' })
  b.ws.send(JSON.stringify(action))
  expect(await b.receive('ERROR')).toMatchObject({ error: 'STALE' })
  await evictDurableObject(roomFor(env, code))
  b.send('REQUEST_STATE_SYNC')
  expect((await b.state('STATE_SYNC')).game.picks).toEqual([null, null])
  b.ws.close()
  expect((await a.state('OPPONENT_DISCONNECTED')).remaining).toBeGreaterThan(0)
  const back = await visitor.connect(code)
  expect((await back.state('OPPONENT_RECONNECTED')).game.picks).toEqual([null, null])
  back.send('SELECT_NUMBER', g, { number: 2, deliveryId: g.deliveryId })
  const finalLock = await back.state('SELECTION_LOCKED')
  expect(finalLock.game.picks).toEqual([null, 2])
  expect(finalLock.locked).toEqual([true, true])
  a.send('REQUEST_STATE_SYNC')
  back.send('REQUEST_STATE_SYNC')
  expect((await a.state('STATE_SYNC')).game.picks).toEqual([6, null])
  expect((await back.state('STATE_SYNC')).game.picks).toEqual([null, 2])
  await due(code)
  expect((await a.state('REVEAL_MOVES')).game.picks).toEqual([6, 2])
})
it('authenticates cookies, rejects invalid names, non-members and cross-site upgrades', async () => {
  const { cookie, player, post } = await guest()
  expect((await api('rooms')).status).toBe(401)
  expect((await api('guest', cookie, 'PUT', { name: '<b>', avatar: 'player' })).status).toBe(400)
  expect(
    (await api('guest', cookie, 'PUT', { name: 'Nova', avatar: 'cup', id: player.id })).status,
  ).toBe(400)
  const { code } = await post('rooms')
  for (const [who, site] of [
    [(await guest()).cookie, origin],
    [cookie, 'https://other.test'],
  ]) {
    const res = await exports.default.fetch(origin + '/api/ws/' + code, {
      headers: { origin: site, Upgrade: 'websocket', cookie: who },
    })
    expect(res.status).toBe(403)
  }
})
it('keeps same-origin sessions first-party and supports trusted split-host guests', async () => {
  const local = await api('guest')
  expect(local.headers.get('set-cookie')).toContain('SameSite=Lax')
  expect(local.headers.get('set-cookie')).not.toContain('Partitioned')

  const site = 'https://preview.example'
  const headers = { origin: site, 'sec-fetch-site': 'cross-site' }
  const url = origin + '/api/guest'
  const preflight = await exports.default.fetch(url, {
    method: 'OPTIONS',
    headers: {
      ...headers,
      'access-control-request-method': 'PUT',
      'access-control-request-headers': 'content-type',
    },
  })
  expect(preflight.status).toBe(204)
  expect(preflight.headers.get('access-control-allow-methods')).toContain('PUT')
  expect(preflight.headers.get('access-control-allow-headers')).toContain('Content-Type')
  expect(preflight.headers.get('set-cookie')).toBeNull()

  const created = await exports.default.fetch(url, { method: 'POST', headers })
  const raw = created.headers.get('set-cookie')!
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=None', 'Partitioned'])
    expect(raw).toContain(flag)
  const cookie = raw.split(';')[0]
  const restored = await exports.default.fetch(url, {
    method: 'POST',
    headers: { ...headers, cookie },
  })
  expect(await restored.json()).toEqual(await created.json())
  const missing = await exports.default.fetch(origin + '/api/rooms', { method: 'POST', headers })
  expect(missing.status).toBe(401)
  for (const res of [preflight, created, restored, missing]) {
    expect(res.headers.get('access-control-allow-origin')).toBe(site)
    expect(res.headers.get('access-control-allow-credentials')).toBe('true')
    expect(res.headers.get('vary')).toContain('Origin')
  }
  const socket = await exports.default.fetch(origin + '/api/ws/queue', {
    headers: { ...headers, cookie, upgrade: 'websocket' },
  })
  expect(socket.status).toBe(101)
  socket.webSocket!.accept()
  sockets.push(socket.webSocket!)
})
it('blocks untrusted preflights, direct mutations and WebSocket upgrades', async () => {
  const { cookie } = await guest()
  for (const site of ['https://play.example.evil.test', 'http://play.example', 'null', '']) {
    const headers = new Headers({ cookie, 'sec-fetch-site': 'cross-site' })
    if (site) headers.set('origin', site)
    for (const method of ['OPTIONS', 'POST', 'GET']) {
      const path = method === 'GET' ? 'ws/queue' : 'rooms'
      if (method === 'GET') headers.set('upgrade', 'websocket')
      const res = await exports.default.fetch(origin + '/api/' + path, { method, headers })
      expect(res.status).toBe(403)
      expect(res.headers.get('access-control-allow-origin')).toBeNull()
    }
  }
  const noOrigin = await exports.default.fetch(origin + '/api/ws/queue', {
    headers: { cookie, upgrade: 'websocket' },
  })
  expect(noOrigin.status).toBe(403)
})
it('rejects invalid, expired and full rooms, and limits invite guesses', async () => {
  const a = await guest(),
    b = await guest(),
    c = await guest()
  expect(await b.post('rooms/ZZZZZZZZ/join')).toMatchObject({ error: 'MISSING' })
  const { code } = await a.post('rooms')
  await due(code)
  expect(await b.post('rooms/' + code + '/join')).toMatchObject({ error: 'EXPIRED' })
  const next = (await a.post('rooms')).code
  const path = 'rooms/' + next + '/join'
  expect(await b.post(path)).toMatchObject({ code: next })
  expect(await c.post(path)).toMatchObject({ error: 'FULL' })
  for (let i = 0; i < 20; i++) await c.post('rooms/ABCDEFGH/join')
  expect(await c.post(path)).toMatchObject({ error: 'RATE' })
})
it('allows one reservation per guest across concurrent private requests', async () => {
  const a = await guest()
  const results = await Promise.all([a.post('rooms'), a.post('rooms')])
  expect(results.filter((r) => r.code)).toHaveLength(1)
  expect(results.filter((r) => r.error === 'BUSY')).toHaveLength(1)
})
it('prevents duplicate queue entries, self matching and cancelled or disconnected tickets', async () => {
  const first = await guest(),
    other = await guest()
  const a = await first.connect('queue'),
    duplicate = await first.connect('queue')
  a.send('JOIN_QUEUE')
  await a.receive('QUEUE_JOINED')
  a.send('JOIN_QUEUE')
  await a.receive('ERROR')
  duplicate.send('JOIN_QUEUE')
  expect(await duplicate.receive('ERROR')).toMatchObject({ error: 'DUPLICATE' })
  a.send('LEAVE_QUEUE')
  await a.receive('QUEUE_LEFT')
  duplicate.send('JOIN_QUEUE')
  await duplicate.receive('QUEUE_JOINED')
  duplicate.ws.close()
  await expect
    .poll(() =>
      runInDurableObject(directory(env), (_i, ctx) => ctx.getWebSockets(first.player.id).length),
    )
    .toBe(1)
  const b = await other.connect('queue')
  b.send('JOIN_QUEUE')
  await b.receive('QUEUE_JOINED')
  a.send('JOIN_QUEUE')
  expect(await a.receive('MATCH_FOUND')).toEqual(await b.receive('MATCH_FOUND'))
})
it('makes disjoint matches under simultaneous load and expires failed handoffs', async () => {
  const guests = await Promise.all(Array.from({ length: 4 }, guest))
  const queue = await Promise.all(guests.map((g) => g.connect('queue')))
  queue.forEach((q) => q.send('JOIN_QUEUE'))
  const rooms = await Promise.all(
    queue.map(async (q) => {
      const result = await q.receive('MATCH_FOUND')
      if (!('code' in result)) throw Error('Not matched')
      return result.code
    }),
  )
  expect(new Set(rooms).size).toBe(2)
  for (const code of rooms) expect(rooms.filter((r) => r === code)).toHaveLength(2)
  expect(await guests[0].post('rooms')).toMatchObject({ error: 'BUSY' })
  await due(rooms[0])
  expect(await guests[0].post('rooms')).toHaveProperty('code')
})
it('enforces deadlines, rejects late picks and resets consecutive misses on manual moves', async () => {
  const { a, b, code } = await pair()
  await due(code)
  const p = await a.state('TURN_STARTED')
  expect(p.automatic).toEqual([true, false])
  a.send('SELECT_NUMBER', p, { deliveryId: p.deliveryId, number: 0 })
  await a.receive('ERROR')
  a.send('SELECT_NUMBER', p, { deliveryId: crypto.randomUUID(), number: 6 })
  await a.receive('ERROR')
  a.send('SELECT_NUMBER', p, { deliveryId: p.deliveryId, number: 5 })
  await a.state('SELECTION_LOCKED')
  await due(code)
  b.send('SELECT_NUMBER', p, { deliveryId: p.deliveryId, number: 4 })
  await b.receive('ERROR')
  const room = await runInDurableObject(roomFor(env, code), (_i, ctx) =>
    ctx.storage.kv.get<Room>('match')!,
  )
  expect(room.missed).toEqual([0, 1])
  expect(room.game.picks[0]).toBe(5)
  expect(room.game.picks[1]).toBeGreaterThan(0)
  expect(room.game.picks[1]).toBeLessThanOrEqual(6)
  await runDurableObjectAlarm(roomFor(env, code))
  expect(
    await runInDurableObject(
      roomFor(env, code),
      (_i, ctx) => ctx.storage.kv.get<Room>('match')!.version,
    ),
  ).toBe(room.version)
})
it('awards a forfeit after three missed decisions', async () => {
  const { a, b, code } = await pair()
  await due(code, (r) => {
    r.missed[0] = 2
    r.deadline = 1
  })
  const end = await b.state('MATCH_ENDED')
  expect(end.forfeit).toBe('missed')
  expect((await a.state('MATCH_ENDED')).game.winner).toBe(1)
})
it('replaces duplicate sockets, preserves a lock, consumes budget and awards disconnect victory', async () => {
  const { a, b, host, code, opening } = await pair()
  const newer = await host.connect(code)
  await newer.state('PLAYER_JOINED')
  await expect.poll(() => a.ws.readyState).toBe(3)
  newer.send('CHOOSE_ODD_EVEN', opening, { call: 'Odd' })
  const p = await newer.state('TURN_STARTED')
  newer.send('SELECT_NUMBER', p, { deliveryId: p.deliveryId, number: 3 })
  await newer.state('SELECTION_LOCKED')
  newer.ws.close()
  const first = await b.state('OPPONENT_DISCONNECTED')
  await due(code, (r) => {
    r.spent[0] = 34000
  })
  const reconnected = await host.connect(code)
  const restored = await reconnected.state('OPPONENT_RECONNECTED')
  expect(restored.game.picks).toEqual([3, null])
  expect(restored.deadline! - Date.now()).toBeLessThanOrEqual(first.remaining! + 100)
  reconnected.ws.close()
  const again = await b.state('OPPONENT_DISCONNECTED')
  expect(again.disconnects[0]! - Date.now()).toBeLessThanOrEqual(6000)
  await due(code, (r) => {
    r.disconnects[0] = 1
  })
  expect((await b.state('MATCH_ENDED')).forfeit).toBe('disconnect')
})
it('cleans up an abandoned room without a winner', async () => {
  const { a, b, code } = await pair()
  a.ws.close()
  await b.state('OPPONENT_DISCONNECTED')
  b.ws.close()
  await expect
    .poll(() =>
      runInDurableObject(
        roomFor(env, code),
        (_i, ctx) => ctx.storage.kv.get<Room>('match')?.sessions,
      ),
    )
    .toEqual([null, null])
  await due(code, (r) => {
    r.disconnects[0] = 1
  })
  const stub = roomFor(env, code)
  expect(
    await runInDurableObject(stub, (_i, ctx) => ctx.storage.kv.get<Room>('match')),
  ).toMatchObject({ status: 'CLOSED', notice: 'abandoned' })
  await due(code)
  expect(await runInDurableObject(stub, (_i, ctx) => ctx.storage.kv.get('match'))).toBeUndefined()
})
it('synchronizes wickets, a tied chase, sudden death, victory and a new match ID', async () => {
  const { a, b, code, opening } = await pair()
  a.send('CHOOSE_ODD_EVEN', opening, { call: 'Even' })
  async function delivery(x: number, y: number, start = 'TURN_STARTED') {
    const p = await a.state(start as ServerEvent['type'])
    const right = await b.state(start as ServerEvent['type'])
    expect(right.deliveryId).toBe(p.deliveryId)
    const body = { number: x, deliveryId: p.deliveryId }
    const stale = a.send('SELECT_NUMBER', p, body)
    b.send('SELECT_NUMBER', p, { ...body, number: y })
    await a.state('SELECTION_LOCKED')
    await b.state('SELECTION_LOCKED')
    await due(code)
    const l = await a.state('REVEAL_MOVES'),
      r = await b.state('REVEAL_MOVES')
    expect(l.game.picks).toEqual([x, y])
    expect(l.game).toEqual(r.game)
    expect(l.startedAt).toBe(r.startedAt)
    await due(code)
    if (!p.game.innings.length) return stale
    const result = await a.state('DELIVERY_RESULT')
    expect((await b.state('DELIVERY_RESULT')).game).toEqual(result.game)
    expect(result.game.innings.at(-1)?.history.at(-1)?.wicket).toBe(x === y)
    await due(code)
    return stale
  }
  const stale = await delivery(4, 2)
  const role = await a.state('TOSS_RESULT')
  expect(role.game.toss?.sum).toBe(6)
  a.send('CHOOSE_ROLE', role, { role: 'Bat' })
  await delivery(4, 4, 'ROLE_ASSIGNED')
  expect((await a.state('INNINGS_ENDED')).game.innings[0].score).toBe(0)
  await due(code)
  await delivery(2, 2, 'INNINGS_STARTED')
  expect((await a.state('INNINGS_ENDED')).game.phase).toBe('SUDDEN_DEATH')
  await due(code)
  await delivery(1, 3, 'INNINGS_STARTED')
  await a.state('INNINGS_ENDED')
  await due(code)
  await delivery(6, 2, 'INNINGS_STARTED')
  const result = await a.state('MATCH_ENDED')
  expect(result.game.winner).toBe(0)
  expect(result.game.innings.map((i) => i.score)).toEqual([0, 0, 3, 6])
  expect((await b.state('MATCH_ENDED')).game).toEqual(result.game)
  a.send('REQUEST_REMATCH', result)
  await b.state('REMATCH_REQUESTED')
  b.send('DECLINE_REMATCH', result)
  expect((await a.state('REMATCH_DECLINED')).notice).toBe('declined')
  b.send('REQUEST_REMATCH', result)
  await a.state('REMATCH_REQUESTED')
  await due(code)
  expect((await a.state('REMATCH_DECLINED')).notice).toBe('timeout')
  a.send('REQUEST_REMATCH', result)
  await a.state('REMATCH_REQUESTED')
  b.send('ACCEPT_REMATCH', result)
  const again = await a.state('REMATCH_ACCEPTED')
  expect(again.matchId).not.toBe(result.matchId)
  expect(again.version).toBeGreaterThan(result.version)
  expect(again.game.innings).toEqual([])
  await roomFor(env, code).leave(opening.players[0].id, result.matchId)
  await roomFor(env, code).leave(opening.players[0].id)
  expect(await roomFor(env, code).holds(opening.players[0].id)).toBe(true)
  a.ws.send(JSON.stringify(stale))
  await a.receive('ERROR')
})

it('ignores a delayed queue cancel and releases both seats on a cancelled handoff', async () => {
  const [one, two, three] = await Promise.all([guest(), guest(), guest()])
  const a = await one.connect('queue')
  a.send('JOIN_QUEUE')
  await a.receive('QUEUE_JOINED')
  const cancel = a.send('LEAVE_QUEUE')
  await a.receive('QUEUE_LEFT')
  a.send('JOIN_QUEUE')
  const ticket = await a.receive('QUEUE_JOINED')
  a.ws.send(JSON.stringify(cancel))
  expect(await a.receive('QUEUE_JOINED')).toEqual(ticket)
  const b = await two.connect('queue')
  b.send('JOIN_QUEUE')
  const assignment = await a.receive('MATCH_FOUND')
  if (!('code' in assignment)) throw Error('Missing assignment')
  expect(await b.receive('MATCH_FOUND')).toEqual(assignment)
  const joined = await one.connect(assignment.code)
  joined.send('PLAYER_READY', await joined.state('PLAYER_JOINED'))
  await joined.state('PLAYER_READY')
  b.send('LEAVE_QUEUE')
  await b.receive('QUEUE_LEFT')
  expect(await joined.state('MATCH_ENDED')).toMatchObject({ status: 'CLOSED', notice: 'left' })
  const retry = await one.connect('queue')
  retry.send('JOIN_QUEUE')
  await retry.receive('QUEUE_JOINED')
  const c = await three.connect('queue')
  c.send('JOIN_QUEUE')
  const newAssignment = await retry.receive('MATCH_FOUND')
  expect(newAssignment).not.toEqual(assignment)
  expect(await c.receive('MATCH_FOUND')).toEqual(newAssignment)
  expect(await two.post('rooms')).toHaveProperty('code')
})

it('releases and re-pairs the ready guest when a matched player disappears before connecting', async () => {
  const [one, two, three] = await Promise.all([guest(), guest(), guest()])
  const a = await one.connect('queue'),
    b = await two.connect('queue')
  a.send('JOIN_QUEUE')
  await a.receive('QUEUE_JOINED')
  b.send('JOIN_QUEUE')
  const first = await a.receive('MATCH_FOUND')
  if (!('code' in first)) throw Error('Missing assignment')
  b.ws.close()
  const waiting = await one.connect(first.code)
  waiting.send('PLAYER_READY', await waiting.state('PLAYER_JOINED'))
  await waiting.state('PLAYER_READY')
  expect(await (await api('guest', two.cookie)).json()).toMatchObject({ active: first.code })
  await due(first.code)
  expect(await waiting.state('MATCH_ENDED')).toMatchObject({ status: 'CLOSED', notice: 'left' })
  const c = await three.connect('queue')
  c.send('JOIN_QUEUE')
  await c.receive('QUEUE_JOINED')
  const again = await one.connect('queue')
  again.send('JOIN_QUEUE')
  const second = await again.receive('MATCH_FOUND')
  expect(await c.receive('MATCH_FOUND')).toEqual(second)
  expect(second).not.toEqual(first)
  expect(await (await api('guest', two.cookie)).json()).toMatchObject({ active: null })
})

it('starts simultaneous rematches once, rejects late accepts and ignores an old match packet', async () => {
  const { a, b, code, opening } = await pair()
  await due(code, (r) => {
    r.missed[0] = 2
    r.deadline = 1
  })
  const end = await a.state('MATCH_ENDED')
  a.send('REQUEST_REMATCH', end)
  await b.state('REMATCH_REQUESTED')
  await due(code)
  await b.state('REMATCH_DECLINED')
  b.send('ACCEPT_REMATCH', end)
  expect(await b.receive('ERROR')).toMatchObject({ error: 'STALE' })
  a.send('REQUEST_REMATCH', end)
  b.send('REQUEST_REMATCH', end)
  const [x, y] = await Promise.all([a.state('REMATCH_ACCEPTED'), b.state('REMATCH_ACCEPTED')])
  expect(x.matchId).toEqual(y.matchId)
  expect(x.matchId).not.toEqual(opening.matchId)
  expect(x.version).toEqual(y.version)
  expect(x.game).toEqual({ phase: 'CALL', turn: 0, picks: [null, null], innings: [] })
  expect(x.pauseLeft).toEqual([40000, 40000])
  b.send('REQUEST_REMATCH', end)
  expect(await b.receive('ERROR')).toMatchObject({ error: 'STALE' })
  b.send('REQUEST_STATE_SYNC')
  expect(await b.state('STATE_SYNC')).toEqual(y)
})

it('cancels on two explicit departures and ignores late leave requests', async () => {
  const { host, visitor, code, opening } = await pair()
  const path = 'rooms/' + code + '/leave?matchId=' + opening.matchId
  await Promise.all([host.post(path), visitor.post(path)])
  await host.post(path)
  const room = roomFor(env, code)
  expect(await room.holds(host.player.id)).toBe(false)
  expect(await room.holds(visitor.player.id)).toBe(false)
  const state = await runInDurableObject(room, (_i, ctx) => ctx.storage.kv.get<Room>('match'))
  expect(state?.status).toBe('CLOSED')
  expect(state?.game.winner).toBeUndefined()
})
