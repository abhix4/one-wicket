import { z } from 'zod'
import { validFormat, type Format, type Series, type Game } from '@one-wicket/game-engine'

export const timing = {
  pick: 12000,
  call: 10000,
  role: 10000,
  grace: 20000,
  budget: 40000,
  rematch: 30000,
  invite: 900000,
  start: 3000,
  lock: 650,
  reveal: 960,
  interval: 4500,
  retention: 300000,
}
export const codeSchema = z.string().regex(/^[A-HJ-NP-Z2-9]{8}$/)
export const profileSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(2)
    .max(14)
    .regex(/^[a-z0-9]+(?:[ _-][a-z0-9]+)*$/i),
  avatar: z.enum(['player', 'bat', 'ball', 'cup']),
})
export const playerSchema = profileSchema.extend({ id: z.uuid() })
export type Profile = z.infer<typeof profileSchema>
export type Player = z.infer<typeof playerSchema>
const seat = z.literal([0, 1])
const ball = z.literal([1, 2, 3, 4, 5, 6])
const moves = z.tuple([ball, ball])
const parity = z.enum(['Odd', 'Even'])
const overs = z.int().min(1).max(20)
export const formatSchema = z
  .strictObject({
    matches: z.literal([1, 3, 5, 7]),
    finish: z.enum(['bestOf', 'all']),
    overs: z.array(overs).min(1).max(7),
  })
  .refine((v) => validFormat(v)) satisfies z.ZodType<Format>
export const seriesSchema = z.strictObject({
  id: z.uuid(),
  format: formatSchema,
  index: z.int().min(0).max(6),
  matchId: z.uuid(),
  wins: z.tuple([z.int().nonnegative(), z.int().nonnegative()]),
  cards: z
    .array(
      z.strictObject({
        matchId: z.uuid(),
        winner: seat,
        innings: z.array(
          z.strictObject({
            batter: seat,
            score: z.int().min(0).max(720),
            balls: z.int().min(0).max(120),
            wicket: z.boolean(),
          }),
        ),
      }),
    )
    .max(7),
  winner: seat.nullable(),
  conceded: seat.nullable(),
}) satisfies z.ZodType<Series>
const gameSchema = z.strictObject({
  overs: overs.optional(),
  phase: z.enum([
    'CALL',
    'PICK',
    'LOCKED',
    'REVEAL',
    'ROLE',
    'RESULT',
    'BREAK',
    'SUDDEN_DEATH',
    'COMPLETE',
  ]),
  turn: z.int().nonnegative(),
  call: parity.optional(),
  winner: seat.optional(),
  picks: z.tuple([ball.nullable(), ball.nullable()]),
  toss: z.strictObject({ moves, sum: z.int(), winner: seat, parity }).optional(),
  innings: z.array(
    z.strictObject({
      batter: seat,
      score: z.int(),
      target: z.int().nullable(),
      limit: z
        .int()
        .min(1)
        .max(120)
        .refine((n) => n === 1 || n % 6 === 0),
      history: z.array(z.strictObject({ moves, runs: z.int(), wicket: z.boolean() })).max(120),
    }),
  ),
}) satisfies z.ZodType<Game>
const flags = z.tuple([z.boolean(), z.boolean()])
const time = z.number()
const snapshot = z.strictObject({
  code: codeSchema,
  series: seriesSchema,
  mode: z.enum(['CASUAL', 'FRIEND']),
  matchId: z.uuid(),
  version: z.int(),
  seat,
  players: z.tuple([playerSchema, playerSchema.nullable()]),
  ready: flags,
  locked: flags,
  automatic: flags,
  status: z.enum(['WAITING', 'STARTING', 'PLAYING', 'COMPLETE', 'CLOSED']),
  game: gameSchema,
  nextPhase: gameSchema.shape.phase.nullable(),
  deliveryId: z.uuid(),
  deadline: time.nullable(),
  startedAt: time,
  disconnects: z.tuple([time.nullable(), time.nullable()]),
  pauseLeft: z.tuple([z.int().nonnegative(), z.int().nonnegative()]),
  remaining: time.nullable(),
  offer: seat.nullable(),
  notice: z.enum(['declined', 'timeout', 'left', 'expired', 'abandoned']).nullable(),
  forfeit: z.enum(['disconnect', 'missed', 'left']).nullable(),
})
export type Snapshot = z.infer<typeof snapshot>
const base = { actionId: z.uuid() }
const room = { ...base, matchId: z.uuid(), seriesId: z.uuid().optional() }
const request = <T extends string>(type: T) => z.strictObject({ ...base, type: z.literal(type) })
function command<T extends string>(type: T) {
  return z.strictObject({ ...room, type: z.literal(type) })
}
export const clientEvent = z.discriminatedUnion('type', [
  z.strictObject({ ...base, type: z.literal('JOIN_QUEUE'), format: formatSchema.optional() }),
  request('LEAVE_QUEUE'),
  request('JOIN_ROOM'),
  request('REQUEST_STATE_SYNC'),
  command('PLAYER_READY'),
  command('NEXT_MATCH'),
  command('LEAVE_MATCH'),
  command('REQUEST_REMATCH'),
  command('ACCEPT_REMATCH'),
  command('DECLINE_REMATCH'),
  z.strictObject({ ...room, type: z.literal('CHOOSE_ODD_EVEN'), call: parity }),
  z.strictObject({ ...room, type: z.literal('SELECT_NUMBER'), number: ball, deliveryId: z.uuid() }),
  z.strictObject({ ...room, type: z.literal('CHOOSE_ROLE'), role: z.enum(['Bat', 'Bowl']) }),
])
export type ClientEvent = z.infer<typeof clientEvent>
type WithoutId<T> = T extends unknown ? Omit<T, 'actionId'> : never
export type Intent = WithoutId<ClientEvent>
export const errors = {
  INVALID: 'Invalid action.',
  NAME: 'Use 2–14 letters or numbers, with single spaces, hyphens or underscores.',
  SESSION: 'Your guest session has expired.',
  MISSING: 'Room not found.',
  FULL: 'Room is full.',
  EXPIRED: 'This invite has expired.',
  LEFT: 'Your opponent has left.',
  BUSY: 'You already have an active match.',
  DUPLICATE: 'You’re already searching in another tab.',
  STALE: 'That turn has ended.',
  RATE: 'Too many attempts. Try again in a minute.',
  UNAVAILABLE: 'Couldn’t connect to the game. Please try again.',
  REPLACED: 'Your match is open in another tab.',
  DENIED: 'You can’t join this match.',
  LOST: 'Connection lost. Please rejoin.',
}
export type Problem = keyof typeof errors
const updateType = z.enum([
  'PLAYER_JOINED',
  'PLAYER_READY',
  'MATCH_STARTING',
  'TOSS_STARTED',
  'TOSS_RESULT',
  'ROLE_ASSIGNED',
  'INNINGS_STARTED',
  'TURN_STARTED',
  'SELECTION_LOCKED',
  'OPPONENT_READY',
  'REVEAL_MOVES',
  'DELIVERY_RESULT',
  'INNINGS_ENDED',
  'MATCH_ENDED',
  'OPPONENT_DISCONNECTED',
  'OPPONENT_RECONNECTED',
  'REMATCH_REQUESTED',
  'REMATCH_ACCEPTED',
  'REMATCH_DECLINED',
  'STATE_SYNC',
])
export type Update = z.infer<typeof updateType>
export const serverEvent = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('CONNECTED'), serverTime: time }),
  z.strictObject({ type: z.literal('QUEUE_JOINED'), since: time }),
  z.strictObject({ type: z.literal('QUEUE_LEFT') }),
  z.strictObject({ type: z.enum(['MATCH_FOUND', 'ROOM_CREATED']), code: codeSchema }),
  z.strictObject({
    type: z.literal('ERROR'),
    error: z.enum(Object.keys(errors) as [Problem, ...Problem[]]),
  }),
  z.strictObject({ type: updateType, serverTime: time, state: snapshot, ack: z.uuid().optional() }),
])
export type ServerEvent = z.infer<typeof serverEvent>
