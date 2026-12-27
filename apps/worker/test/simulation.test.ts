import { assert, it } from 'vitest'
import { createSeries, other, quickPlay, type Ball, type Seat } from '@one-wicket/game-engine'
import { timing, type ClientEvent, type Snapshot, type Update } from '@one-wicket/shared'
import { connect, disconnect, duePhase, initial, seats, view } from '../src/state'
import { command } from '../src/commands'

// Only decisions and delays use the PRNG. Opaque UUIDs never influence play.
function randomSource(seed: number) {
  let n = seed
  return (limit: number) => {
    n ^= n << 13
    n ^= n >>> 17
    n ^= n << 5
    return (n >>> 0) % limit
  }
}

function simulate(seed: number, trace: string[]) {
  const draw = randomSource(seed)
  const player = (name: string) => ({ name, avatar: 'player' as const, id: crypto.randomUUID() })
  let now = 0
  const overs = [1, 2, 3, 5, 10, 20][(seed - 1) % 6]
  const format = { ...quickPlay(), overs: [overs] }
  let room = initial('SEEDAAAA', player('Host'), player('Guest'), now, createSeries(format))
  const scored = new Set<string>()
  const clients: (Snapshot | undefined)[] = []
  const mail: { at: number; socket: string; state: Snapshot }[] = []

  function deliver(until: number) {
    mail.sort((a, b) => a.at - b.at)
    while (mail.length && mail[0].at <= until) {
      const { socket, state } = mail.shift()!
      const s = state.seat
      if (room.sessions[s] !== socket || state.version <= (clients[s]?.version ?? -1)) continue
      clients[s] = state
    }
  }
  function publish(event: Update) {
    room.version++
    if (event === 'DELIVERY_RESULT') {
      assert.isFalse(scored.has(room.deliveryId), 'Scored twice')
      scored.add(room.deliveryId)
    }
    const innings = room.game.innings
    assert.equal(
      innings.reduce((n, i) => n + i.history.length, 0),
      scored.size,
    )
    for (const i of innings) {
      assert.isAtMost(i.history.length, i.limit)
      let score = 0
      for (const d of i.history) {
        assert.equal(d.wicket, d.moves[0] === d.moves[1])
        assert.equal(d.runs, d.wicket ? 0 : d.moves[i.batter])
        score += d.runs
      }
      assert.equal(i.score, score)
    }
    for (const s of seats) {
      const socket = room.sessions[s]
      if (!socket) continue
      const state = structuredClone(view(room, s))
      if (state.game.phase === 'PICK' || state.game.phase === 'LOCKED') {
        assert.equal(state.game.picks[other(s)], null)
        assert.equal(state.game.picks[s], room.game.picks[s])
        assert.equal(state.locked[other(s)], room.game.picks[other(s)] !== null)
      }
      // Include snapshots that arrive after a reconnect or after the next turn.
      mail.push({ at: now + draw(4000), socket, state })
    }
    deliver(now)
  }
  function converge() {
    deliver(Infinity)
    for (const s of seats) assert.deepEqual(clients[s], view(room, s))
    assert.deepEqual(clients[0]!.game, clients[1]!.game)
  }
  function alarm() {
    now = room.deadline! + draw(25)
    const event = duePhase(room, now, draw)
    if (!event || event === 'PURGE') throw Error('Missing due event')
    publish(event)
    assert.equal(duePhase(room, now, draw), undefined, 'Alarm retry advanced again')
  }
  function interrupt(s: Seat, overlap: boolean) {
    const { deadline, startedAt } = room
    const lost = now
    trace.push(overlap ? 'both-offline' : 'refresh-' + s)
    disconnect(room, s, now)
    publish('OPPONENT_DISCONNECTED')
    const paused = room.remaining
    if (overlap) {
      now += 30
      disconnect(room, other(s), now)
      publish('OPPONENT_DISCONNECTED')
    }
    // Simulate hibernation by discarding object references. Refresh loses all
    // local state, so the seat and any pending lock must come from the snapshot.
    room = structuredClone(room)
    clients[s] = undefined
    now += 50 + draw(950)
    assert.equal(duePhase(room, now, draw), undefined)
    publish(connect(room, s, crypto.randomUUID(), now))
    if (overlap) {
      assert.equal(room.remaining, paused)
      assert.equal(room.deadline, null)
      now += 50
      publish(connect(room, other(s), crypto.randomUUID(), now))
    }
    assert.equal(room.deadline, deadline! + (now - lost))
    assert.equal(room.startedAt, startedAt + (now - lost))
    assert.equal(room.remaining, null)
  }
  function ids() {
    return { seriesId: room.series.id, matchId: room.matchId, actionId: crypto.randomUUID() }
  }
  function commit(s: Seat, event: ClientEvent) {
    const result = command(room, s, event, now)
    if (result === 'STALE' || result === 'STATE_SYNC') throw Error('Rejected ' + event.type)
    if (result === 'REMATCH_ACCEPTED') scored.clear()
    publish(result)
    const before = JSON.stringify(room)
    assert.equal(
      command(room, s, event, now),
      result === 'REMATCH_ACCEPTED' ? 'STALE' : 'STATE_SYNC',
    )
    assert.equal(JSON.stringify(room), before, 'Retry changed persisted state')
  }
  function move() {
    return {
      type: 'SELECT_NUMBER' as const,
      ...ids(),
      deliveryId: room.deliveryId,
      number: (1 + draw(6)) as Ball,
    }
  }
  for (const s of seats) {
    publish(connect(room, s, crypto.randomUUID(), now))
    commit(s, { type: 'PLAYER_READY', ...ids() })
  }
  alarm()
  const call = draw(2) ? 'Even' : 'Odd'
  trace.push(call)
  commit(0, { type: 'CHOOSE_ODD_EVEN', call, ...ids() })
  let old: ClientEvent | undefined
  while (room.status !== 'COMPLETE') {
    if (room.version > 200 + overs * 120 || room.status === 'CLOSED')
      throw Error('Game did not converge')
    const g = room.game
    if (g.phase === 'ROLE') {
      const role = draw(2) ? 'Bat' : 'Bowl'
      trace.push(role)
      commit(g.toss!.winner, { type: 'CHOOSE_ROLE', role, ...ids() })
    } else if (g.phase === 'PICK') {
      const s = draw(2) as Seat
      const first = move(),
        second = move()
      trace.push(s + ':' + first.number + '/' + second.number)
      if (old) assert.equal(command(room, s, { ...old, ...ids() }, now), 'STALE')
      now += 1 + draw(400)
      commit(s, first)
      if (g.turn === 1 || draw(6) === 0) interrupt(s, draw(3) === 0)
      // Force a timeout on the first turn and race one millisecond before the
      // deadline on the second. Later misses vary but never force a forfeit.
      if (g.turn === 1 || (g.turn > 2 && draw(7) === 0 && !room.missed[other(s)])) {
        trace.push('late')
        alarm()
        assert.equal(command(room, other(s), second, now), 'STALE')
        assert.isTrue(room.automatic[other(s)])
      } else {
        now = room.deadline! - 1
        assert.equal(duePhase(room, now, draw), undefined)
        commit(other(s), second)
      }
      old = first
    } else {
      if (g.phase === 'LOCKED' && g.turn === 2) interrupt(0, true)
      if (g.phase === 'REVEAL' && draw(3) === 0) interrupt(1, false)
      alarm()
    }
  }
  converge()
  assert.isAtLeast(room.game.innings.length, 2)
  const final = room.game.innings.at(-1)!
  assert.equal(room.game.winner, final.score >= final.target! ? final.batter : other(final.batter))
  const prior = room.matchId
  const seriesId = room.series.id
  assert.equal(room.series.winner, room.game.winner)
  assert.equal(room.series.cards.length, 1)
  assert.equal(room.series.cards[0].matchId, prior)
  assert.equal(room.game.innings[0].limit, overs * 6)
  assert.equal(room.game.innings[1].limit, overs * 6)
  for (const s of seats) commit(s, { type: 'REQUEST_REMATCH', ...ids() })
  assert.notEqual(room.matchId, prior)
  assert.notEqual(room.series.id, seriesId)
  assert.deepEqual(room.series.format, format)
  assert.deepEqual(room.series.cards, [])
  assert.deepEqual(room.series.wins, [0, 0])
  assert.equal(command(room, 0, old!, now), 'STALE')
  assert.equal(room.status, 'STARTING')
  assert.equal(room.actions.length, 0)
  assert.deepEqual(room.game.innings, [])
  assert.deepEqual(room.game.picks, [null, null])
  assert.deepEqual(room.missed, [0, 0])
  assert.deepEqual(view(room, 0).pauseLeft, [timing.budget, timing.budget])
  converge()
}

it.each(Array.from({ length: 100 }, (_, i) => i + 1))('fault simulation seed %i', (seed) => {
  const trace: string[] = []
  try {
    simulate(seed, trace)
  } catch (error) {
    throw new Error('Seed ' + seed + ': ' + trace.join(' '), { cause: error })
  }
})
