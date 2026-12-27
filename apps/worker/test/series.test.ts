import { expect, it } from 'vitest'
import { env, exports } from 'cloudflare:workers'
import { evictDurableObject, runInDurableObject, runDurableObjectAlarm } from 'cloudflare:test'
import { quickPlay, type Format, type Seat } from '@one-wicket/game-engine'
import type { ClientEvent, ServerEvent, Snapshot } from '@one-wicket/shared'
import { roomFor, directory } from '../src/common'
import { duePhase, type Room } from '../src/state'
import { command } from '../src/commands'
import { api, due, guest, origin, pair } from './harness'

const custom: Format = { matches: 3, finish: 'bestOf', overs: [1, 2, 5] }
type Pair = Awaited<ReturnType<typeof pair>>

async function preview(code: string, cookie: string) {
  const res = await api('rooms/' + code, cookie, 'GET')
  expect(res.headers.get('Cache-Control')).toContain('no-store')
  return res.json<{ format: Format; seriesId: string }>()
}
it('rejects invalid and ambiguous room settings before any seat is assigned', async () => {
  const host = await guest()
  for (const format of [
    { ...custom, matches: 2, overs: [1, 2] },
    { ...custom, matches: 9, overs: Array(9).fill(1) },
    { ...custom, overs: [1, 2] },
    { ...custom, overs: [1, 0, 5] },
    { ...custom, overs: [1, 1.5, 5] },
    { ...custom, overs: [1, 2, 21] },
    { ...custom, overs: [1, '2', 3] },
    { ...custom, finish: 'fast' },
    { ...quickPlay(), finish: 'all' },
    { ...custom, score: 5 },
    null,
  ])
    expect(await host.post('rooms', { format })).toEqual({ error: 'INVALID' })
  expect(await host.post('rooms', { settings: custom })).toEqual({ error: 'INVALID' })
  const broken = await exports.default.fetch(origin + '/api/rooms', {
    method: 'POST',
    headers: { origin, cookie: host.cookie },
    body: '{',
  })
  expect(broken.status).toBe(400)
  expect(await host.post('rooms', { format: custom })).toHaveProperty('code')
})

it('previews only the agreed rules, requires consent, and refuses a third seat', async () => {
  const [host, visitor, third] = await Promise.all([guest(), guest(), guest()])
  const { code } = await host.post('rooms', { format: custom })
  const path = 'rooms/' + code
  expect((await api(path, '', 'GET')).status).toBe(401)
  const offered = await preview(code, visitor.cookie)
  expect(offered).toEqual({ format: custom, seriesId: expect.any(String) })
  expect(await preview(code, third.cookie)).toEqual(offered)
  const join = path + '/join'
  expect(await visitor.post(join)).toEqual({ error: 'STALE' })
  expect(await visitor.post(join, { seriesId: crypto.randomUUID() })).toEqual({ error: 'STALE' })
  expect(await visitor.post(join, { ...offered })).toEqual({ error: 'INVALID' })
  expect(await roomFor(env, code).holds(visitor.player.id)).toBe(false)
  expect(await visitor.post(join, { seriesId: offered.seriesId })).toEqual({ code })
  expect(await preview(code, third.cookie)).toEqual({ error: 'FULL' })
  expect(await third.post(join, { seriesId: offered.seriesId })).toEqual({ error: 'FULL' })
  const viewer = await visitor.connect(code)
  expect(await viewer.state('PLAYER_JOINED')).toMatchObject({
    seat: 1,
    series: { id: offered.seriesId, format: custom },
  })
  const second = await third.post('rooms', { format: custom })
  await due(second.code)
  expect(await preview(second.code, host.cookie)).toEqual({ error: 'EXPIRED' })
})

it('recovers pre-series Quick play storage, actions and pending picks through hibernation', async () => {
  const { a, b, opening, code } = await pair()
  const stub = roomFor(env, code)
  a.send('CHOOSE_ODD_EVEN', opening, { call: 'Odd', seriesId: undefined })
  const turn = await a.state('TURN_STARTED')
  const lock = a.send('SELECT_NUMBER', turn, {
    deliveryId: turn.deliveryId,
    number: 5,
    seriesId: undefined,
  })
  await a.state('SELECTION_LOCKED')
  await runInDurableObject(stub, (_, ctx) => {
    const r = ctx.storage.kv.get<Room>('match')!
    const { series, ...legacy } = r
    ctx.storage.kv.put('match', legacy)
  })
  await evictDurableObject(stub)
  a.ws.send(JSON.stringify(lock))
  const restored = await a.state('STATE_SYNC')
  expect(restored).toMatchObject({
    series: { format: quickPlay(), matchId: opening.matchId },
    game: { picks: [5, null] },
  })
  await evictDurableObject(stub)
  b.send('REQUEST_STATE_SYNC')
  const remote = await b.state('STATE_SYNC')
  expect(remote.series).toEqual(restored.series)
  expect(remote.game.picks).toEqual([null, null])
  b.send('SELECT_NUMBER', turn, {
    deliveryId: turn.deliveryId,
    number: 3,
    seriesId: crypto.randomUUID(),
  })
  expect(await b.receive('ERROR')).toMatchObject({ error: 'STALE' })
  b.send('SELECT_NUMBER', turn, { deliveryId: turn.deliveryId, number: 3, seriesId: undefined })
  expect((await b.state('SELECTION_LOCKED')).game.picks).toEqual([null, 3])
})

it('partitions the casual queue by count, uniform overs and finish rule across hibernation', async () => {
  const guests = await Promise.all(Array.from({ length: 8 }, guest))
  const clients = await Promise.all(guests.map((g) => g.connect('queue')))
  const formats: Format[] = [
    { ...custom, overs: [2, 2, 2] },
    { ...custom, finish: 'all', overs: [2, 2, 2] },
    { ...custom, overs: [1, 1, 1] },
    quickPlay(),
  ]
  clients[0].send('JOIN_QUEUE', undefined, { format: custom })
  expect(await clients[0].receive('ERROR')).toMatchObject({ error: 'INVALID' })
  for (const [i, format] of formats.entries()) {
    const join = clients[i].send('JOIN_QUEUE', undefined, { format })
    await clients[i].receive('QUEUE_JOINED')
    if (i === 0) {
      clients[i].ws.send(JSON.stringify({ ...join, format: quickPlay() }))
      expect(await clients[i].receive('ERROR')).toMatchObject({ error: 'STALE' })
    }
  }
  await evictDurableObject(directory(env))
  const rooms = new Set<string>()
  for (const i of [1, 3, 2, 0]) {
    const peer = clients[i + 4]
    peer.send('JOIN_QUEUE', undefined, i === 3 ? {} : { format: formats[i] })
    const match = await peer.receive('MATCH_FOUND')
    if (!('code' in match)) throw Error('Failed assignment')
    expect(await clients[i].receive('MATCH_FOUND')).toEqual(match)
    expect(rooms.has(match.code)).toBe(false)
    rooms.add(match.code)
    const socket = await guests[i].connect(match.code)
    const room = await socket.state('PLAYER_JOINED')
    expect(room.mode).toBe('CASUAL')
    expect(room.series.format).toEqual(formats[i])
    expect(room.players.map((p) => p?.id)).toEqual([guests[i].player.id, guests[i + 4].player.id])
  }
})

it('denies settings changes, mismatched series and early Next or rematch actions', async () => {
  const { a, opening, host, code } = await pair(custom)
  for (const seriesId of [undefined, crypto.randomUUID()]) {
    a.send('CHOOSE_ODD_EVEN', opening, { call: 'Even', seriesId })
    expect(await a.receive('ERROR')).toMatchObject({ error: 'STALE' })
    a.send('LEAVE_MATCH', opening, { seriesId })
    expect(await a.receive('ERROR')).toMatchObject({ error: 'STALE' })
    await host.post(
      'rooms/' +
        code +
        '/leave?matchId=' +
        opening.matchId +
        (seriesId ? '&seriesId=' + seriesId : ''),
    )
  }
  a.send('CHOOSE_ODD_EVEN', opening, { call: 'Even', format: quickPlay() })
  expect(await a.receive('ERROR')).toMatchObject({ error: 'INVALID' })
  for (const type of ['NEXT_MATCH', 'REQUEST_REMATCH'] as const) {
    a.send(type, opening)
    expect(await a.receive('ERROR')).toMatchObject({ error: 'STALE' })
  }
  a.send('REQUEST_STATE_SYNC')
  expect(await a.state('STATE_SYNC')).toEqual(opening)
})

// Run real Workerd sockets. Only the alarm timestamps are advanced.
async function same({ a, b }: Pair, type: ServerEvent['type']) {
  const [x, y] = await Promise.all([a.state(type), b.state(type)])
  expect(y).toEqual({ ...x, seat: 1 })
  return x
}
async function ball(p: Pair, stage: ServerEvent['type'], x: number, y: number, settle = true) {
  const turn = await same(p, stage)
  const first = p.a.send('SELECT_NUMBER', turn, { deliveryId: turn.deliveryId, number: x })
  const own = await p.a.state('SELECTION_LOCKED')
  const peer = await p.b.state('OPPONENT_READY')
  expect(own.game.picks).toEqual([x, null])
  expect(peer.game.picks).toEqual([null, null])
  p.b.send('SELECT_NUMBER', turn, { deliveryId: turn.deliveryId, number: y })
  expect((await p.a.state('OPPONENT_READY')).game.picks).toEqual([x, null])
  expect((await p.b.state('SELECTION_LOCKED')).game.picks).toEqual([null, y])
  await due(p.code)
  const revealed = await same(p, 'REVEAL_MOVES')
  expect(revealed.game.picks).toEqual([x, y])
  await due(p.code)
  if (turn.game.innings.length) {
    const result = await same(p, 'DELIVERY_RESULT')
    p.a.ws.send(JSON.stringify(first))
    expect(await p.a.state('STATE_SYNC')).toEqual(result)
    if (settle) await due(p.code)
  }
  return first
}
async function bat(p: Pair, seat: Seat) {
  p.a.send('CHOOSE_ODD_EVEN', p.opening, { call: 'Odd' })
  await ball(p, 'TURN_STARTED', 1, 2)
  p.a.send('CHOOSE_ROLE', await same(p, 'TOSS_RESULT'), { role: seat === 0 ? 'Bat' : 'Bowl' })
}
async function finishMatch(p: Pair, winner: Seat) {
  await bat(p, winner === 0 ? 1 : 0)
  await ball(p, 'ROLE_ASSIGNED', 4, 4)
  const interval = await same(p, 'INNINGS_ENDED')
  expect(interval.game.innings[0]).toMatchObject({
    score: 0,
    limit: interval.series.format.overs[interval.series.index] * 6,
  })
  await due(p.code)
  const prior = await ball(p, 'INNINGS_STARTED', 6, 1)
  const result = await same(p, 'MATCH_ENDED')
  expect(result.game.winner).toBe(winner)
  expect(result.ready).toEqual([false, false])
  expect(result.series.cards).toHaveLength(result.series.index + 1)
  expect(result.series.cards.at(-1)).toMatchObject({ matchId: result.matchId, winner })
  await runDurableObjectAlarm(roomFor(env, p.code))
  p.a.ws.send(JSON.stringify(prior))
  expect(await p.a.state('STATE_SYNC')).toEqual(result)
  return result
}
async function beginNext(p: Pair, end: Snapshot) {
  const next = await same(p, 'MATCH_STARTING')
  expect(next.series).toEqual({ ...end.series, index: end.series.index + 1, matchId: next.matchId })
  expect(next.matchId).not.toBe(end.matchId)
  expect(next.game).toMatchObject({ phase: 'CALL', turn: 0, picks: [null, null], innings: [] })
  expect(next.game.overs ?? 1).toBe(next.series.format.overs[next.series.index])
  expect(next.pauseLeft).toEqual([40000, 40000])
  expect(next.players).toEqual(end.players)
  p.a.send('NEXT_MATCH', end)
  expect(await p.a.receive('ERROR')).toMatchObject({ error: 'STALE' })
  await due(p.code)
  p.opening = await same(p, 'TOSS_STARTED')
}
async function bothReady(p: Pair, end: Snapshot) {
  p.a.send('NEXT_MATCH', end)
  p.b.send('NEXT_MATCH', end)
  await beginNext(p, end)
}

it('plays 1/2/5, waits for a disconnected ready player, starts one decider and replays from zero', async () => {
  const p = await pair(custom)
  const first = await finishMatch(p, 0)
  expect(first.series.wins).toEqual([1, 0])
  p.a.send('REQUEST_REMATCH', first)
  expect(await p.a.receive('ERROR')).toMatchObject({ error: 'STALE' })
  const vote = p.a.send('NEXT_MATCH', first)
  const ready = await same(p, 'PLAYER_READY')
  expect(ready.ready).toEqual([true, false])
  p.a.ws.send(JSON.stringify(vote))
  expect(await p.a.state('STATE_SYNC')).toEqual(ready)
  p.a.ws.close()
  await p.b.state('OPPONENT_DISCONNECTED')
  p.b.send('NEXT_MATCH', first)
  expect(await p.b.state('PLAYER_READY')).toMatchObject({ status: 'COMPLETE', ready: [true, true] })
  await evictDurableObject(roomFor(env, p.code))
  p.a = await p.host.connect(p.code)
  await beginNext(p, first)
  const second = await finishMatch(p, 1)
  expect(second.series.wins).toEqual([1, 1])
  await bothReady(p, second)
  const final = await finishMatch(p, 0)
  expect(final.series).toMatchObject({ wins: [2, 1], winner: 0, conceded: null })
  expect(new Set(final.series.cards.map((c) => c.matchId)).size).toBe(3)
  p.a.send('REQUEST_REMATCH', final)
  p.b.send('REQUEST_REMATCH', final)
  const fresh = await same(p, 'REMATCH_ACCEPTED')
  expect(fresh.series).toMatchObject({
    format: custom,
    cards: [],
    wins: [0, 0],
    index: 0,
    winner: null,
  })
  expect(fresh.series.id).not.toBe(first.series.id)
  expect(fresh.matchId).not.toBe(final.matchId)
  p.a.send('LEAVE_MATCH', final)
  expect(await p.a.receive('ERROR')).toMatchObject({ error: 'STALE' })
})

it.each(['all', 'bestOf'] as const)('honours a 2–0 lead under %s', async (finish) => {
  const p = await pair({ ...custom, finish })
  await bothReady(p, await finishMatch(p, 1))
  const second = await finishMatch(p, 1)
  expect(second.series.wins).toEqual([0, 2])
  if (finish === 'all') {
    expect(second.series.winner).toBeNull()
    await bothReady(p, second)
    const last = await finishMatch(p, 0)
    expect(last.series).toMatchObject({ winner: 1, wins: [1, 2] })
  } else {
    expect(second.series.winner).toBe(1)
    p.a.send('NEXT_MATCH', second)
    expect(await p.a.receive('ERROR')).toMatchObject({ error: 'STALE' })
  }
})

it.each(['left', 'disconnect'] as const)(
  'preserves the winning scorecard on an intermission forfeit by its winner (%s)',
  async (reason) => {
    const p = await pair(custom)
    const end = await finishMatch(p, 0)
    if (reason === 'left') p.a.send('LEAVE_MATCH', end)
    else {
      p.a.ws.close()
      const lost = await p.b.state('OPPONENT_DISCONNECTED')
      expect(lost.disconnects[0]).toBeGreaterThan(Date.now())
      await due(p.code, (r) => {
        r.disconnects[0] = 1
      })
    }
    const final = await p.b.state('MATCH_ENDED')
    expect(final.forfeit).toBe(reason)
    expect(final.game).toEqual(end.game)
    expect(final.series).toEqual({ ...end.series, winner: 1, conceded: 0 })
    p.b.send('NEXT_MATCH', end)
    expect(await p.b.receive('ERROR')).toMatchObject({ error: 'STALE' })
  },
)

it('restores a chase after the sixth ball and keeps the target through the new over', async () => {
  const p = await pair({ matches: 5, finish: 'all', overs: [20, 1, 3, 5, 10] })
  await bat(p, 0)
  await ball(p, 'ROLE_ASSIGNED', 6, 1)
  await ball(p, 'TURN_STARTED', 2, 2)
  await same(p, 'INNINGS_ENDED')
  await due(p.code)
  for (let i = 0; i < 6; i++) await ball(p, i ? 'TURN_STARTED' : 'INNINGS_STARTED', 2, 1)
  const next = await same(p, 'TURN_STARTED')
  const chase = next.game.innings[1]
  expect(chase).toMatchObject({ target: 7, score: 6, limit: 120 })
  expect(chase.history).toHaveLength(6)
  p.b.ws.close()
  const paused = await p.a.state('OPPONENT_DISCONNECTED')
  expect(paused.remaining).toBeGreaterThan(0)
  await evictDurableObject(roomFor(env, p.code))
  p.b = await p.visitor.connect(p.code)
  const restored = await same(p, 'OPPONENT_RECONNECTED')
  expect(restored.game).toEqual(next.game)
  expect(restored.deliveryId).toBe(next.deliveryId)
  p.a.send('REQUEST_STATE_SYNC')
  p.b.send('REQUEST_STATE_SYNC')
  await ball(p, 'STATE_SYNC', 2, 1)
  const final = await same(p, 'MATCH_ENDED')
  expect(final.series.cards[0].innings[1]).toEqual({ batter: 1, score: 7, balls: 7, wicket: false })
  await bothReady(p, final)
  await due(p.code, (r) => {
    r.missed[0] = 2
    r.deadline = 1
  })
  const lost = await same(p, 'MATCH_ENDED')
  expect(lost.forfeit).toBe('missed')
  expect(lost.series).toMatchObject({
    winner: 1,
    conceded: 0,
    wins: [0, 1],
    cards: final.series.cards,
  })
})

it('does not reverse a scored Quick play win if the winner leaves during the final result', async () => {
  const p = await pair()
  await bat(p, 1)
  await ball(p, 'ROLE_ASSIGNED', 4, 4)
  await same(p, 'INNINGS_ENDED')
  await due(p.code)
  await ball(p, 'INNINGS_STARTED', 6, 2, false)
  p.a.send('LEAVE_MATCH', p.opening)
  const final = await p.b.state('MATCH_ENDED')
  expect(final.series).toMatchObject({ winner: 0, conceded: null, wins: [1, 0] })
  expect(final.series.cards).toHaveLength(1)
  expect(final.forfeit).toBeNull()
})

it('persists two full 20-over histories, 720 runs and the original retry token', async () => {
  const p = await pair({ matches: 7, finish: 'bestOf', overs: [20, 1, 2, 3, 5, 10, 20] })
  const stub = roomFor(env, p.code)
  // Run 239 deliveries on the controllable room clock. Store exactly the room
  // the handler would publish, evict it, then play ball 240 on both sockets.
  const call = await runInDurableObject(stub, (_, ctx) => {
    const r = ctx.storage.kv.get<Room>('match')!
    let now = Date.now()
    const ids = () => ({ seriesId: r.series.id, matchId: r.matchId, actionId: crypto.randomUUID() })
    const first = { ...ids(), type: 'CHOOSE_ODD_EVEN' as const, call: 'Odd' as const }
    function accept(s: Seat, e: ClientEvent) {
      if (command(r, s, e, now) === 'STALE') throw Error('Rejected ' + e.type)
      r.version++
    }
    accept(0, first)
    while (r.game.innings[1]?.history.length !== 119 || r.game.phase !== 'PICK') {
      if (r.game.phase === 'PICK') {
        const deliveryId = r.deliveryId
        accept(0, {
          type: 'SELECT_NUMBER',
          ...ids(),
          number: r.game.innings.length === 1 ? 6 : 1,
          deliveryId,
        })
        accept(1, { type: 'SELECT_NUMBER', ...ids(), number: 2, deliveryId })
      } else if (r.game.phase === 'ROLE') accept(0, { ...ids(), type: 'CHOOSE_ROLE', role: 'Bat' })
      else {
        now = r.deadline!
        if (!duePhase(r, now) || r.version > 1300) throw Error('Twenty-over fixture stalled')
        r.version++
      }
    }
    r.startedAt = Date.now()
    r.deadline = r.startedAt + 12000
    ctx.storage.kv.put('match', r)
    ctx.waitUntil(ctx.storage.setAlarm(r.deadline))
    return first
  })
  await evictDurableObject(stub)
  p.a.ws.send(JSON.stringify(call))
  p.b.send('REQUEST_STATE_SYNC')
  await ball(p, 'STATE_SYNC', 1, 2)
  const final = await same(p, 'MATCH_ENDED')
  expect(final.series.cards[0].innings).toEqual([
    { batter: 0, score: 720, balls: 120, wicket: false },
    { batter: 1, score: 240, balls: 120, wicket: false },
  ])
  expect(final.game.innings[1].target).toBe(721)
  expect(final.series.wins).toEqual([1, 0])
})
