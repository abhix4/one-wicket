import { other, transition, type Seat } from '@one-wicket/game-engine'
import { timing as t, type ClientEvent, type Update } from '@one-wicket/shared'
import { agrees, between, schedule, start, pick, type Room } from './state'

// Socket ownership, sync requests and departures are handled by GameRoom.
// This is the same authoritative command path used by the virtual-clock tests.
export function command(r: Room, s: Seat, e: ClientEvent, now: number): Update | 'STALE' {
  if (!('matchId' in e) || e.matchId !== r.matchId || !agrees(r, e.seriesId) || !r.sessions[s])
    return 'STALE'
  const { actionId, matchId, seriesId, ...intentFields } = e
  const intent = JSON.stringify(intentFields)
  const accepted = r.actions.find((a) => a.id === actionId)
  if (accepted) return accepted.seat === s && accepted.intent === intent ? 'STATE_SYNC' : 'STALE'

  const g = r.game
  let event: Update
  if (
    (r.status === 'WAITING' && e.type === 'PLAYER_READY') ||
    (between(r) && e.type === 'NEXT_MATCH')
  ) {
    if (r.ready[s]) return 'STATE_SYNC'
    r.ready[s] = true
    event = r.ready.every(Boolean) && r.sessions.every(Boolean) ? start(r, now) : 'PLAYER_READY'
  } else if (r.status === 'COMPLETE' && !between(r) && r.notice !== 'left') {
    if (e.type === 'REQUEST_REMATCH' && r.offer === null) {
      r.offer = s
      r.notice = null
      schedule(r, t.rematch, now)
      event = 'REMATCH_REQUESTED'
    } else if (r.offer === other(s) && e.type === 'DECLINE_REMATCH') {
      r.offer = null
      r.notice = 'declined'
      schedule(r, t.retention, now)
      event = 'REMATCH_DECLINED'
    } else if (
      r.offer === other(s) &&
      r.sessions[other(s)] &&
      (e.type === 'ACCEPT_REMATCH' || e.type === 'REQUEST_REMATCH')
    ) {
      event = start(r, now)
    } else return 'STALE'
  } else if (r.status === 'PLAYING' && r.deadline !== null && now < r.deadline) {
    if (e.type === 'CHOOSE_ODD_EVEN' && s === 0 && g.phase === 'CALL') {
      r.game = transition(g, { type: 'call', call: e.call })
      event = pick(r, now)
    } else if (e.type === 'CHOOSE_ROLE' && g.phase === 'ROLE' && g.toss?.winner === s) {
      r.game = transition(g, { type: 'role', seat: s, role: e.role })
      pick(r, now)
      event = 'ROLE_ASSIGNED'
    } else if (e.type === 'SELECT_NUMBER' && e.deliveryId === r.deliveryId && g.phase === 'PICK') {
      const changed = transition(g, { type: 'pick', seat: s, turn: g.turn, number: e.number })
      if (changed === g) return 'STALE'
      r.game = changed
      r.automatic[s] = false
      if (changed.phase === 'LOCKED') schedule(r, t.lock, now)
      event = 'SELECTION_LOCKED'
    } else return 'STALE'
    r.missed[s] = 0
  } else return 'STALE'

  // A fresh toss in another match already replaced the ID and emptied the log.
  if (matchId === r.matchId) {
    r.actions.push({ id: actionId, seat: s, intent })
    // Two decisions per delivery from both innings plus toss, role and
    // readiness. Cover a full 20-over game while bounding repeated tiebreaks.
    if (r.actions.length > 512) r.actions.shift()
  }
  return event
}
