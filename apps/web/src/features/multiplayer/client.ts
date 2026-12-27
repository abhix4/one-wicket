import { newId, quickPlay, type Format } from '@one-wicket/game-engine'
import { createStore } from 'zustand/vanilla'
import type { Profile, Player, Problem, Snapshot, Intent, ClientEvent } from '@one-wicket/shared'

type Status =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'SEARCHING'
  | 'MATCH_FOUND'
  | 'IN_GAME'
  | 'RECONNECTING'
  | 'MATCH_COMPLETE'
  | 'ERROR'
type Destination = 'queue' | 'create' | 'friend' | 'invite' | 'room'
type State = {
  format: Format
  inviteId?: string
  status: Status
  screen: Destination | null
  player?: Player
  code: string
  room?: Snapshot
  selection?: Extract<ClientEvent, { type: 'SELECT_NUMBER' }>
  lostAt?: number
  assigning?: boolean
  since: number
  offset: number
  error?: Problem
}
const initial: State = {
  status: 'DISCONNECTED',
  format: quickPlay(),
  inviteId: undefined,
  screen: null,
  code: '',
  since: 0,
  offset: 0,
  lostAt: undefined,
  assigning: false,
  selection: undefined,
}
export const online = createStore<State>(() => initial)
const set = online.setState
const state = online.getState
const apiOrigin = import.meta.env.VITE_API_URL || location.origin
const socketOrigin = import.meta.env.VITE_WS_URL || apiOrigin.replace(/^http/, 'ws')

// The lobby and offline bot do not need the protocol validator.
let protocol: typeof import('@one-wicket/shared')
function problem(e: unknown): Problem {
  return typeof e === 'string' && protocol && Object.hasOwn(protocol.errors, e)
    ? (e as Problem)
    : 'UNAVAILABLE'
}
async function request<T>(
  path: string,
  body?: Profile | { format: Format } | { seriesId: string },
  method = 'POST',
): Promise<T> {
  const res = await fetch(new URL('/api/' + path, apiOrigin), {
    method,
    credentials: 'include',
    body: body && JSON.stringify(body),
    headers: body ? { 'content-type': 'application/json' } : undefined,
    signal: AbortSignal.timeout(8000),
  })
  const data = await res.json()
  if (!res.ok) throw problem(data.error)
  return data
}
let guestRequest: Promise<{ player: Player; active: string | null }> | undefined
export function guest() {
  guestRequest ??= import('@one-wicket/shared')
    .then((module) => {
      protocol = module
      return request<{ player: Player; active: string | null }>('guest')
    })
    .then((data) => {
      set({ player: data.player })
      return data
    })
    .finally(() => {
      guestRequest = undefined
    })
  return guestRequest
}
export async function edit(profile: Profile) {
  const { player } = await request<{ player: Player }>('guest', profile, 'PUT')
  set({ player })
}
let ws: WebSocket | undefined
let epoch = 0,
  retries = 0,
  delay = 0,
  watchdog = 0,
  backoff = 0,
  highest = -1
let overdue = 0
let sync: { actionId: string; at: number } | undefined
let pending: Snapshot | undefined
function roomPath(code: string) {
  history.replaceState({ playing: true, playerId: state().player?.id }, '', '/room/' + code)
}
function clearSocket() {
  clearTimeout(delay)
  clearTimeout(watchdog)
  clearTimeout(backoff)
  clearTimeout(overdue)
  sync = undefined
  pending = undefined
  const old = ws
  ws = undefined
  old?.close()
}
function fail(reason: unknown) {
  clearSocket()
  set({ status: 'ERROR', error: problem(reason), selection: undefined })
}
export function send(intent: Intent) {
  if (ws?.readyState !== WebSocket.OPEN) return
  const actionId = newId()
  if ('matchId' in intent)
    intent = { ...intent, seriesId: intent.seriesId ?? state().room?.series.id }
  if (intent.type === 'REQUEST_STATE_SYNC') sync = { actionId, at: Date.now() }
  if (intent.type === 'SELECT_NUMBER') {
    // Guard both the pointer and the key handler synchronously, before React paints.
    if (state().selection) return
    set({ selection: { ...intent, actionId } })
  }
  ws.send(JSON.stringify({ ...intent, actionId }))
}
function resumeSearch() {
  history.replaceState(null, '', '/')
  void startOnline('queue', '', state().format)
}
function showRoom(r: Snapshot) {
  const { selection, room, status, assigning } = state()
  if (r.status === 'CLOSED') {
    if (r.mode === 'CASUAL' && r.notice === 'left' && (assigning || room?.status === 'WAITING'))
      return resumeSearch()
    fail(r.notice === 'expired' ? 'EXPIRED' : 'LEFT')
    return
  }
  const outstanding =
    selection &&
    selection.deliveryId === r.deliveryId &&
    selection.matchId === r.matchId &&
    r.game.phase === 'PICK' &&
    !r.locked[r.seat]
  // Re-use the original action ID only when the fresh snapshot still needs our pick.
  if (
    outstanding &&
    r.remaining === null &&
    (status === 'RECONNECTING' || room?.remaining != null) &&
    ws?.readyState === WebSocket.OPEN
  )
    ws.send(JSON.stringify(selection))
  set({
    room: r,
    format: r.series.format,
    assigning: r.mode === 'CASUAL' && r.status === 'WAITING',
    lostAt: undefined,
    selection: outstanding ? selection : undefined,
    status:
      r.status === 'COMPLETE'
        ? 'MATCH_COMPLETE'
        : r.status === 'PLAYING'
          ? 'IN_GAME'
          : r.status === 'STARTING'
            ? 'MATCH_FOUND'
            : 'CONNECTED',
    error: undefined,
  })
}
function display(r: Snapshot, at: number) {
  if (r.version <= highest) return
  highest = r.version
  // Only probe if an expected transition is overdue. Quiet rooms need no heartbeat.
  clearTimeout(overdue)
  const due = r.deadline ?? Math.min(...r.disconnects.filter((n): n is number => n !== null))
  if (Number.isFinite(due))
    overdue = window.setTimeout(
      () => {
        send({ type: 'REQUEST_STATE_SYNC' })
        watchdog = window.setTimeout(retry, 3000)
      },
      Math.max(0, due - at) + 2200,
    )
  clearTimeout(delay)
  pending = r
  const wait = r.startedAt - at
  if (wait > 0 && wait < 1000)
    delay = window.setTimeout(() => {
      if (pending === r) showRoom(r)
    }, wait)
  else showRoom(r)
  if (r.status === 'WAITING' && !r.ready[r.seat])
    send({ type: 'PLAYER_READY', matchId: r.matchId, seriesId: r.series.id })
}
function retry() {
  if (state().status === 'ERROR' || !state().screen) return
  clearSocket()
  if (retries >= 9) return fail('LOST')
  set({ status: 'RECONNECTING', lostAt: state().lostAt ?? Date.now() })
  const attempt = epoch
  backoff = window.setTimeout(
    async () => {
      if (attempt !== epoch) return
      const { code, screen } = state()
      try {
        const old = state().player?.id
        const result = await guest()
        if (attempt !== epoch) return
        if (old !== result.player.id) return fail('SESSION')
        if (screen === 'queue' && result.active) return enter(result.active)
        if (code && result.active !== code) {
          if (state().assigning && !result.active) return resumeSearch()
          return fail('LEFT')
        }
        connect(code || 'queue')
      } catch {
        if (attempt === epoch) retry()
      }
    },
    Math.min(3500, 350 * 2 ** retries++) * (0.78 + Math.random() * 0.44),
  )
}
function connect(channel: string) {
  clearSocket()
  highest = -1
  const socket = new WebSocket(new URL('/api/ws/' + channel, socketOrigin))
  ws = socket
  const started = Date.now()
  watchdog = window.setTimeout(() => {
    if (ws === socket) retry()
  }, 6000)
  socket.onclose = (e) => {
    if (ws !== socket) return
    if (e.code === 4001) return fail('REPLACED')
    if (e.code === 4003) return fail('SESSION')
    if (e.code === 4004) return fail('EXPIRED')
    retry()
  }
  socket.onmessage = (event) => {
    if (ws !== socket) return
    let msg
    try {
      msg = protocol.serverEvent.parse(JSON.parse(event.data))
    } catch {
      return fail('UNAVAILABLE')
    }
    switch (msg.type) {
      case 'ERROR':
        if (msg.error === 'STALE') {
          send({ type: 'REQUEST_STATE_SYNC' })
          return
        }
        return fail(msg.error)
      case 'CONNECTED':
        set({ offset: msg.serverTime - (Date.now() + started) / 2 })
        if (channel === 'queue') send({ type: 'JOIN_QUEUE', format: state().format })
        else {
          send({ type: 'JOIN_ROOM' })
          send({ type: 'REQUEST_STATE_SYNC' })
        }
        return
      case 'QUEUE_JOINED':
        clearTimeout(watchdog)
        retries = 0
        set({ status: 'SEARCHING', since: msg.since })
        return
      case 'MATCH_FOUND':
        return enter(msg.code)
      case 'QUEUE_LEFT':
      case 'ROOM_CREATED':
        return
      default: {
        if (!('state' in msg) || msg.state.code !== channel) return
        clearTimeout(watchdog)
        retries = 0
        const now = Date.now()
        if (sync && msg.ack === sync.actionId) {
          set({ offset: msg.serverTime - (sync.at + now) / 2 })
          sync = undefined
        }
        display(msg.state, now + state().offset)
      }
    }
  }
}
function enter(code: string) {
  roomPath(code)
  set({ screen: 'room', code, status: 'CONNECTING', assigning: state().screen === 'queue' })
  connect(code)
}
export async function startOnline(
  screen: Destination,
  code = '',
  format: Format = quickPlay(),
  inviteId?: string,
) {
  const attempt = ++epoch
  if (screen === 'friend') history.replaceState(null, '', '/')
  if (screen === 'invite' && /^[A-HJ-NP-Z2-9]{8}$/.test(code))
    history.replaceState(null, '', '/room/' + code)
  retries = 0
  clearSocket()
  set({
    ...initial,
    screen,
    code,
    format,
    inviteId,
    room: undefined,
    error: undefined,
    status: 'CONNECTING',
  })
  try {
    const { active } = await guest()
    if (attempt !== epoch) return
    if (active && (!code || active === code)) return enter(active)
    if (
      screen === 'room' &&
      history.state?.playing &&
      history.state?.playerId !== state().player?.id
    )
      return fail('SESSION')
    if (screen === 'queue') return connect('queue')
    if (screen === 'friend') return set({ status: 'CONNECTED' })
    // Looking up an invitation never reserves a seat. Consent is bound to
    // this server-issued series, including for links opened in a fresh profile.
    if (screen === 'invite' || (screen === 'room' && !inviteId)) {
      if (!protocol.codeSchema.safeParse(code).success) return fail('MISSING')
      const preview = await request<{ format: Format; seriesId: string }>(
        'rooms/' + code,
        undefined,
        'GET',
      )
      if (attempt !== epoch) return
      set({
        status: 'CONNECTED',
        screen: 'invite',
        format: protocol.formatSchema.parse(preview.format),
        inviteId: preview.seriesId,
      })
      return
    }
    const result = await request<{ code: string }>(
      screen === 'create' ? 'rooms' : 'rooms/' + encodeURIComponent(code) + '/join',
      screen === 'create' ? { format } : { seriesId: inviteId! },
    )
    if (attempt === epoch) enter(result.code)
    else await request('rooms/' + result.code + '/leave')
  } catch (e) {
    if (attempt === epoch) fail(e)
  }
}
export function retryOnline() {
  const { screen, code, format, inviteId } = state()
  if (screen) void startOnline(screen, code, format, inviteId)
}
export async function leaveOnline(next?: 'queue' | 'create', format?: Format) {
  const { screen, code, room, error } = state()
  const ticket = ++epoch
  if (screen === 'queue' && error !== 'DUPLICATE') send({ type: 'LEAVE_QUEUE' })
  if (room && error !== 'REPLACED') send({ type: 'LEAVE_MATCH', matchId: room.matchId })
  clearSocket()
  history.replaceState(null, '', '/')
  set({ ...initial, room: undefined, error: undefined })
  if (screen === 'room' && code && error !== 'REPLACED') {
    try {
      await request(
        'rooms/' +
          code +
          '/leave' +
          (room ? '?matchId=' + room.matchId + '&seriesId=' + room.series.id : ''),
      )
    } catch {
      /* Disconnect grace covers an offline exit. */
    }
  }
  if (next && epoch === ticket)
    void startOnline(
      next,
      '',
      format ?? (room?.mode === 'CASUAL' ? room.series.format : quickPlay()),
    )
}
export function resumeOnLoad() {
  if (state().screen) return
  const code = location.pathname.match(/^\/room\/([^/]*)\/?$/)?.[1]
  if (code !== undefined)
    void startOnline(history.state?.playing ? 'room' : 'invite', code.toUpperCase())
}
export function monitor() {
  function syncNow() {
    if (document.visibilityState === 'visible' && state().room) send({ type: 'REQUEST_STATE_SYNC' })
  }
  function lost() {
    if (ws) retry()
  }
  function restored() {
    if (state().status === 'RECONNECTING') {
      clearTimeout(backoff)
      retries = 0
      retry()
    } else syncNow()
  }
  addEventListener('offline', lost)
  addEventListener('online', restored)
  document.addEventListener('visibilitychange', syncNow)
  resumeOnLoad()
  return () => {
    removeEventListener('offline', lost)
    removeEventListener('online', restored)
    document.removeEventListener('visibilitychange', syncNow)
  }
}
