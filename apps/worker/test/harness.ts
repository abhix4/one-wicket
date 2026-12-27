import { expect, afterEach } from 'vitest'
import { env, exports } from 'cloudflare:workers'
import { reset, runInDurableObject, runDurableObjectAlarm } from 'cloudflare:test'
import {
  serverEvent,
  type ServerEvent,
  type ClientEvent,
  type Snapshot,
  type Player,
} from '@one-wicket/shared'
import type { Format } from '@one-wicket/game-engine'
import { roomFor, type Bindings } from '../src/common'
import type { Room } from '../src/state'
declare global {
  namespace Cloudflare {
    interface Env extends Bindings {}
    interface GlobalProps {
      mainModule: typeof import('../src/index')
    }
  }
}
export const sockets: WebSocket[] = []
afterEach(async () => {
  for (const s of sockets.splice(0)) s.close()
  await reset()
})
export const origin = 'https://onewicket.test'
export function api(path: string, cookie = '', method = 'POST', data?: unknown) {
  return exports.default.fetch(origin + '/api/' + path, {
    method,
    headers: { cookie, origin, 'content-type': 'application/json' },
    body: JSON.stringify(data),
  })
}
export async function guest() {
  const res = await api('guest')
  expect(res.status).toBe(200)
  const cookie = res.headers.get('set-cookie')!.split(';')[0]
  const { player } = await res.json<{ player: Player }>()
  const post = async (path: string, data?: unknown) =>
    (await api(path, cookie, 'POST', data)).json<{ code: string; error?: string }>()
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
  let wake: (() => void) | undefined
  ws.addEventListener('message', (e) => {
    const raw = String(e.data)
    if (raw.includes('ow_session') || raw.includes(cookie.split('=')[1]))
      throw Error('Credential in frame')
    messages.push(serverEvent.parse(JSON.parse(raw)))
    wake?.()
  })
  ws.accept()
  async function receive(type: ServerEvent['type']) {
    for (;;) {
      while (messages.length) {
        const msg = messages.shift()!
        if (msg.type === type) return msg
      }
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Missing ' + type)), 2000)
        wake = () => {
          clearTimeout(timer)
          wake = undefined
          resolve()
        }
      })
    }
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
      ...(m ? { matchId: m.matchId, seriesId: m.series.id } : {}),
      ...body,
    }
    ws.send(JSON.stringify(data))
    return data
  }
  await receive('CONNECTED')
  return { ws, send, receive, state, messages }
}
export async function due(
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
export async function pair(format?: Format) {
  const host = await guest(),
    visitor = await guest()
  const { code } = await host.post('rooms', format && { format })
  expect(code).toHaveLength(8)
  const a = await host.connect(code)
  const r = await a.state('PLAYER_JOINED')
  a.send('PLAYER_READY', r)
  await a.state('PLAYER_READY')
  expect(
    await visitor.post('rooms/' + code + '/join', format && { seriesId: r.series.id }),
  ).toEqual({ code })
  const b = await visitor.connect(code)
  b.send('PLAYER_READY', await b.state('PLAYER_JOINED'))
  await b.state('MATCH_STARTING')
  await due(code)
  const opening = await a.state('TOSS_STARTED')
  expect(opening.game).toEqual((await b.state('TOSS_STARTED')).game)
  return { host, visitor, code, a, b, opening }
}
