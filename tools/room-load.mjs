// Node 24. Start an isolated Worker, play ten matches concurrently, leave, then
// verify every session has been released. No production URL or guest is accepted.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

async function port() {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const result = server.address().port
  await new Promise((resolve) => server.close(resolve))
  return String(result)
}

async function bounded(promise, label, ms = 15000) {
  let timer
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Timed out waiting for ' + label)), ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

const address = await port()
const inspector = await port()
const root = await mkdtemp(join(tmpdir(), 'wicket-protocol-'))
const origin = 'http://127.0.0.1:' + address
const empty = join(root, 'empty.env')
await writeFile(empty, '')
const worker = spawn(
  process.execPath,
  [
    'node_modules/wrangler/wrangler-dist/cli.js',
    'dev',
    '--local',
    '--ip',
    '127.0.0.1',
    '--port',
    address,
    '--inspector-port',
    inspector,
    '--env-file',
    empty,
    '--persist-to',
    root,
    '--show-interactive-dev-session=false',
  ],
  {
    cwd: new URL('../apps/worker/', import.meta.url),
    env: {
      PATH: process.env.PATH,
      HOME: root,
      WRANGLER_LOG_PATH: root,
      WRANGLER_SEND_METRICS: 'false',
      WRANGLER_HIDE_BANNER: 'true',
      NO_COLOR: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  },
)
const exit = once(worker, 'exit')
const sockets = new Set()
const rooms = new Set()
let frames = 0
let active = 0
let peak = 0
let workerErrors = 0

async function player() {
  let cookie = ''
  async function request(path, data, method = 'POST') {
    const res = await fetch(origin + '/api/' + path, {
      headers: { cookie, origin, 'content-type': 'application/json' },
      method,
      body: JSON.stringify(data),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    assert.equal(res.status, 200, 'HTTP ' + res.status + ' at ' + path.split('/')[0])
    if (!cookie) cookie = res.headers.get('set-cookie').split(';')[0]
    return res.json()
  }
  const { player } = await request('guest')
  function connect(code, ids, seat, preview) {
    const socket = new WebSocket(origin.replace('http:', 'ws:') + '/api/ws/' + code, {
      headers: { cookie, origin },
    })
    sockets.add(socket)
    const closed = once(socket, 'close')
    const inbox = []
    let changed = Promise.withResolvers()
    let version = -1
    let failure
    function wake() {
      changed.resolve()
      changed = Promise.withResolvers()
    }
    socket.onmessage = ({ data }) => {
      try {
        const { state, type } = JSON.parse(data)
        if (type === 'CONNECTED') return
        assert.ok(state, 'Unexpected message ' + type)
        assert.ok(
          !data.includes('ow_session') && !data.includes(cookie.slice(cookie.indexOf('=') + 1)),
        )
        assert.equal(state.code, code)
        assert.equal(state.seat, seat)
        assert.equal(state.series.id, preview.seriesId)
        assert.equal(state.series.matchId, state.matchId)
        assert.deepEqual(state.series.format, preview.format)
        assert.deepEqual(
          state.players.map((p) => p.id),
          ids,
        )
        assert.ok(state.version >= version)
        if (['PICK', 'LOCKED'].includes(state.game.phase))
          assert.equal(state.game.picks[1 - seat], null)
        version = state.version
        frames++
        inbox.push({ type, state })
      } catch (e) {
        failure = e
      }
      wake()
    }
    socket.onerror = () => {
      failure = Error('Socket error')
      wake()
    }
    async function wait(type) {
      for (;;) {
        if (failure) throw failure
        while (inbox.length) {
          const next = inbox.shift()
          if (next.type === type) return next.state
        }
        await changed.promise
      }
    }
    return {
      read: (type) => bounded(wait(type), type),
      send: (type, state, extra) =>
        socket.send(
          JSON.stringify({
            type,
            matchId: state.matchId,
            seriesId: state.series.id,
            actionId: crypto.randomUUID(),
            ...extra,
          }),
        ),
      async leave(matchId) {
        await request(
          'rooms/' + code + '/leave?matchId=' + matchId + '&seriesId=' + preview.seriesId,
        )
        await bounded(closed, 'socket close')
        if (failure) throw failure
        assert.equal((await request('guest')).active, null)
        sockets.delete(socket)
      },
    }
  }
  return { request, connect, id: player.id }
}

async function match(overs, n) {
  const players = await Promise.all([player(), player()])
  const format = { matches: 1, finish: 'bestOf', overs: [overs] }
  const { code } = await players[0].request('rooms', { format })
  assert.ok(!rooms.has(code))
  rooms.add(code)
  const preview = await players[1].request('rooms/' + code, undefined, 'GET')
  assert.deepEqual(preview.format, format)
  await players[1].request('rooms/' + code + '/join', { seriesId: preview.seriesId })
  const ids = players.map((p) => p.id)
  const clients = players.map((p, i) => p.connect(code, ids, i, preview))
  async function both(type) {
    const [a, b] = await Promise.all(clients.map((c) => c.read(type)))
    assert.deepEqual({ ...a, seat: 1 }, b)
    return a
  }
  await Promise.all(clients.map(async (c) => c.send('PLAYER_READY', await c.read('PLAYER_JOINED'))))
  await both('MATCH_STARTING')
  peak = Math.max(peak, ++active)
  clients[0].send('CHOOSE_ODD_EVEN', await both('TOSS_STARTED'), { call: 'Odd' })
  async function ball(x, y, event) {
    const state = await both(event)
    clients.forEach((c, i) =>
      c.send('SELECT_NUMBER', state, {
        deliveryId: state.deliveryId,
        number: [x, y][i],
      }),
    )
    const reveal = await both('REVEAL_MOVES')
    assert.deepEqual(reveal.game.picks, [x, y])
    if (state.game.innings.length) await both('DELIVERY_RESULT')
  }
  await ball(1, 2, 'TURN_STARTED')
  clients[0].send('CHOOSE_ROLE', await both('TOSS_RESULT'), { role: 'Bat' })
  const score = 1 + (n % 5)
  await ball(score, 6, 'ROLE_ASSIGNED')
  await ball(2, 2, 'TURN_STARTED')
  await both('INNINGS_ENDED')
  await ball(1, n % 2 ? score + 1 : 1, 'INNINGS_STARTED')
  const result = await both('MATCH_ENDED')
  assert.equal(result.game.winner, n % 2)
  assert.equal(result.series.winner, n % 2)
  assert.equal(result.series.cards.length, 1)
  assert.equal(result.series.cards[0].matchId, result.matchId)
  assert.ok(result.game.innings.every((i) => i.limit === format.overs[0] * 6))
  assert.deepEqual(
    result.game.innings.map((i) => i.score),
    [score, n % 2 ? score + 1 : 0],
  )
  active--
  await Promise.all(clients.map((c) => c.leave(result.matchId)))
}

try {
  const ready = Promise.withResolvers()
  worker.stdout.on('data', (data) => {
    if (String(data).includes('Ready on')) ready.resolve()
  })
  worker.stderr.on('data', (data) => {
    if (String(data).includes('ERROR')) workerErrors++
  })
  exit.then(() => ready.reject(Error('Local Worker exited before startup')))
  await bounded(ready.promise, 'local Worker', 30000)
  await Promise.all([1, 2, 3, 5, 10, 20, 4, 7, 13, 19].map(match))
  assert.equal(peak, 10)
  assert.equal(sockets.size, 0)
  assert.equal(workerErrors, 0)
  console.log({
    simultaneousRooms: peak,
    protocolClients: 20,
    frames,
    closed: 20,
    active,
    workerErrors,
  })
} finally {
  for (const socket of sockets) socket.close()
  worker.kill('SIGTERM')
  await bounded(exit, 'Worker shutdown')
  await rm(root, { recursive: true, force: true })
}
