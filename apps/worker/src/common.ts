import { clientEvent, type ServerEvent, type Problem, type Player } from '@one-wicket/shared'
import type { GameRoom } from './GameRoom'
import type { Matchmaker } from './Matchmaker'
export interface Bindings {
  ALLOWED_ORIGINS?: string
  ROOMS: DurableObjectNamespace<GameRoom>
  MATCHMAKER: DurableObjectNamespace<Matchmaker>
}
export type SeatResult = { code: string } | { error: Problem }
export const directory = (env: Bindings) => env.MATCHMAKER.getByName('casual:global')
export const roomFor = (env: Bindings, code: string) => env.ROOMS.getByName(code)
export function send(ws: WebSocket, event: ServerEvent) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(event))
}
export function reject(ws: WebSocket, error: Problem = 'INVALID') {
  send(ws, { type: 'ERROR', error })
}
export function decode(message: string | ArrayBuffer) {
  if (typeof message !== 'string' || message.length > 1024) return
  try {
    return clientEvent.safeParse(JSON.parse(message)).data
  } catch {
    return
  }
}
export function upgrade(ctx: DurableObjectState, tag: string, attachment: unknown) {
  const [client, server] = Object.values(new WebSocketPair())
  ctx.acceptWebSocket(server, [tag])
  server.serializeAttachment(attachment)
  send(server, { type: 'CONNECTED', serverTime: Date.now() })
  return new Response(null, { status: 101, webSocket: client })
}
export function internalRequest(player: Player) {
  return new Request('https://internal/socket', {
    headers: { Upgrade: 'websocket', 'X-Guest': JSON.stringify(player) },
  })
}
export function random(max: number) {
  const data = new Uint32Array(1)
  do crypto.getRandomValues(data)
  while (data[0] >= Math.floor(2 ** 32 / max) * max)
  return data[0] % max
}
