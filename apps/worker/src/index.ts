import { Hono } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import {
  profileSchema,
  codeSchema,
  formatSchema,
  seriesSchema,
  type Player,
} from '@one-wicket/shared'
import { quickPlay } from '@one-wicket/game-engine'
import { type Bindings, directory, roomFor, internalRequest } from './common'
export { GameRoom } from './GameRoom'
export { Matchmaker } from './Matchmaker'

const api = new Hono<{
  Bindings: Bindings
  Variables: { guest: Player; ip: string; crossOrigin: boolean }
}>()
const cookie = 'ow_session'
api.onError((_err, c) => c.json({ error: 'UNAVAILABLE' }, 503))
api.notFound((c) => c.json({ error: 'MISSING' }, 404))

// Enforce the same origin policy on mutations and upgrades, even for requests
// that browsers can send without a CORS preflight.
api.use('/api/*', async (c, next) => {
  const origin = c.req.header('origin')
  const upgrade = c.req.header('upgrade')
  const crossOrigin = !!origin && origin !== new URL(c.req.url).origin
  c.set('crossOrigin', crossOrigin)
  if (!crossOrigin) {
    if ((!origin && upgrade) || c.req.header('sec-fetch-site') === 'cross-site')
      return c.json({ error: 'DENIED' }, 403)
    return next()
  }
  const allowed = c.env.ALLOWED_ORIGINS?.split(',').some((entry) => entry.trim() === origin)
  if (!allowed || !/^https?:\/\//.test(origin)) return c.json({ error: 'DENIED' }, 403)
  if (upgrade) return next()
  return cors({
    origin,
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT'],
    allowHeaders: ['Content-Type'],
    maxAge: 600,
  })(c, next)
})
api.get('/api/health', (c) => c.json({ ok: true }))
api.use('/api/*', bodyLimit({ maxSize: 1024, onError: (c) => c.json({ error: 'INVALID' }, 413) }))
api.use('/api/*', async (c, next) => {
  c.set('ip', c.req.header('cf-connecting-ip') || 'local')
  if (c.req.method === 'POST' && c.req.path === '/api/guest') return next()
  const guest = await directory(c.env).verify(getCookie(c, cookie))
  if (!guest) return c.json({ error: 'SESSION' }, 401)
  c.set('guest', guest)
  return next()
})
api.post('/api/guest', async (c) => {
  const session = await directory(c.env).session(getCookie(c, cookie), c.get('ip'))
  if (!session) return c.json({ error: 'RATE' }, 429)
  const secure = new URL(c.req.url).protocol === 'https:'
  const partitioned = secure && c.get('crossOrigin')
  setCookie(c, cookie, session.token, {
    path: '/',
    httpOnly: true,
    sameSite: partitioned ? 'None' : 'Lax',
    secure,
    partitioned,
    maxAge: 86400,
  })
  return c.json({ player: session.player, active: session.active })
})
api.put('/api/guest', async (c) => {
  const profile = profileSchema.safeParse(await c.req.json().catch(() => null))
  if (!profile.success) return c.json({ error: 'NAME' }, 400)
  const player = await directory(c.env).edit(getCookie(c, cookie)!, profile.data)
  return player ? c.json({ player }) : c.json({ error: 'SESSION' }, 401)
})
// Old Quick play clients send an empty body. A malformed or misspelled
// setting must never silently select the default instead.
function optionalBody(text: string, key: string): Record<string, unknown> | null {
  if (!text) return {}
  try {
    const body = JSON.parse(text)
    if (
      body &&
      typeof body === 'object' &&
      !Array.isArray(body) &&
      Object.keys(body).every((name) => name === key)
    )
      return body
  } catch {
    return null
  }
  return null
}
api.post('/api/rooms', async (c) => {
  const body = optionalBody(await c.req.text(), 'format')
  if (!body) return c.json({ error: 'INVALID' }, 400)
  const format = formatSchema.safeParse(body.format === undefined ? quickPlay() : body.format)
  if (!format.success) return c.json({ error: 'INVALID' }, 400)
  const created = await directory(c.env).reserve(c.get('guest'), c.get('ip'), {
    format: format.data,
  })
  if ('error' in created) return c.json(created, 409)
  return c.json({ type: 'ROOM_CREATED', code: created.code })
})
api.get('/api/rooms/:code', async (c) => {
  c.header('Cache-Control', 'private, no-store')
  const code = codeSchema.safeParse(c.req.param('code'))
  if (!code.success) return c.json({ error: 'MISSING' }, 404)
  const preview = await directory(c.env).preview(c.get('guest').id, c.get('ip'), code.data)
  return 'error' in preview ? c.json(preview, 409) : c.json(preview)
})
api.post('/api/rooms/:code/join', async (c) => {
  const code = codeSchema.safeParse(c.req.param('code'))
  if (!code.success) return c.json({ error: 'MISSING' }, 404)
  const body = optionalBody(await c.req.text(), 'seriesId')
  if (!body) return c.json({ error: 'INVALID' }, 400)
  const agreed = seriesSchema.shape.id.optional().safeParse(body.seriesId)
  if (!agreed.success) return c.json({ error: 'INVALID' }, 400)
  const result = await directory(c.env).reserve(c.get('guest'), c.get('ip'), {
    code: code.data,
    seriesId: agreed.data,
  })
  return 'error' in result ? c.json(result, 409) : c.json(result)
})
api.post('/api/rooms/:code/leave', async (c) => {
  const code = codeSchema.safeParse(c.req.param('code'))
  if (!code.success) return c.json({ error: 'MISSING' }, 404)
  await roomFor(c.env, code.data).leave(
    c.get('guest').id,
    c.req.query('matchId'),
    c.req.query('seriesId'),
  )
  return c.json({ ok: true })
})
api.get('/api/ws/:channel', async (c) => {
  if (c.req.header('upgrade')?.toLowerCase() !== 'websocket')
    return c.json({ error: 'INVALID' }, 426)
  const key = c.req.param('channel')
  if (key !== 'queue' && !codeSchema.safeParse(key).success)
    return c.json({ error: 'MISSING' }, 404)
  const stub = key === 'queue' ? directory(c.env) : roomFor(c.env, key)
  return stub.fetch(internalRequest(c.get('guest')))
})
export default api
