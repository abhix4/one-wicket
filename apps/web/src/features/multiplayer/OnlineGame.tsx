import { ballIcon } from '../../assets/ballIcon'
import { useEffect, useMemo, useState, useRef } from 'react'
import { SetupDialog } from '../setup/Setup'
import { other, type Format, type Game, type Ball } from '@one-wicket/game-engine'
import { timing, type Snapshot } from '@one-wicket/shared'
import { useStore } from 'zustand'
import { stopEffects, type Sound } from '../../lib/sound'
import { MatchSurface } from '../practice/Practice'
import { useCues } from '../practice/useMatch'
import { wonResult, type Match } from '../practice/controller'
import { send, leaveOnline, online } from './client'

// The pitch always places the local player on the left. Only swap the view.
function perspective(r: Snapshot): Game {
  const g = r.game
  const game: Game =
    r.seat === 0
      ? { ...g }
      : {
          ...g,
          picks: [g.picks[1], g.picks[0]],
          winner: g.winner === undefined ? undefined : other(g.winner),
          toss: g.toss && {
            ...g.toss,
            winner: other(g.toss.winner),
            moves: [g.toss.moves[1], g.toss.moves[0]],
          },
          innings: g.innings.map((i) => ({
            ...i,
            batter: other(i.batter),
            history: i.history.map((d) => ({ ...d, moves: [d.moves[1], d.moves[0]] })),
          })),
        }
  if (game.phase === 'PICK' && game.picks[0] !== null) game.phase = 'LOCKED'
  return game
}
export function OnlineGame({
  setCasual,
  room: r,
  sound,
  now,
  lost,
}: {
  setCasual: (f: Format) => void
  room: Snapshot
  sound: Sound
  now: number
  lost: boolean
}) {
  const [setting, setup] = useState(false)
  const [dialog, show] = useState<'exit' | 'change' | null>(null)
  const selection = useStore(online, (state) => state.selection)
  const disconnected = useStore(online, (state) => state.lostAt)
  const offset = useStore(online, (state) => state.offset)
  const s = r.seat,
    o = other(s),
    opponent = r.players[o]!
  const graceEnd =
    r.disconnects[s] ??
    (disconnected ?? Date.now()) + offset + Math.min(timing.grace, r.pauseLeft[s])
  const grace = Math.max(0, Math.ceil((graceEnd - now) / 1000))
  const lockedFirst = useRef('')
  if (r.game.phase === 'PICK' && r.locked[s]) lockedFirst.current = r.deliveryId
  const key = [r.matchId, r.game.phase, r.game.turn, r.game.picks[s], r.locked[o]].join('/')
  const game = useMemo(() => {
    const view = perspective(r)
    if (selection && view.phase === 'PICK') view.picks = [selection.number, null]
    return view
  }, [key, selection])
  const seconds = Math.max(
    0,
    Math.ceil((r.deadline === null ? (r.remaining ?? 0) : r.deadline - now) / 1000),
  )
  const frozen = lost || r.remaining !== null
  useEffect(() => {
    if (frozen) stopEffects()
  }, [frozen])
  const picking = game.phase === 'PICK' && !selection && !frozen && !dialog
  function pick(number: Ball) {
    if (!picking) return
    send({ type: 'SELECT_NUMBER', matchId: r.matchId, deliveryId: r.deliveryId, number })
  }
  useEffect(() => {
    if (!picking) return
    function onKey(e: KeyboardEvent) {
      if (/^[1-6]$/.test(e.key) && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey)
        pick(Number(e.key) as Ball)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [picking, key, r.version])
  const lastCue = useRef('')
  const cueId = r.deliveryId + game.phase + seconds
  const canAct =
    picking ||
    (game.phase === 'CALL' && s === 0) ||
    (game.phase === 'ROLE' && game.toss?.winner === 0)
  useEffect(() => {
    if (
      canAct &&
      !frozen &&
      !document.hidden &&
      seconds <= 3 &&
      seconds > 0 &&
      lastCue.current !== cueId
    ) {
      sound.fx('hover')
      lastCue.current = cueId
    }
  }, [cueId, canAct, frozen, sound, seconds])
  useCues(game, wonResult(game, r.series, s), (cue) => {
    // A resumed snapshot may already be well past the impact.
    if (
      !document.hidden &&
      !frozen &&
      (game.phase === 'LOCKED' || Date.now() + offset - r.startedAt < 360)
    )
      sound.fx(cue)
  })
  const auto =
    r.automatic[s] && r.automatic[o]
      ? 'Both picks were automatic.'
      : r.automatic[s]
        ? 'Your move was automatic.'
        : r.automatic[o]
          ? opponent.name + ' had an automatic move.'
          : ''
  const match: Match = {
    mode: r.mode,
    series: r.series,
    advanceMatch() {
      if (!frozen && !r.ready[s]) send({ type: 'NEXT_MATCH', matchId: r.matchId })
    },
    changeFormat() {
      setup(true)
    },
    state: r,
    game,
    seconds,
    frozen,
    sending: !!selection,
    auto,
    count: seconds,
    rival: { name: opponent.name, character: opponent.avatar },
    lag: 0,
    now,
    alreadyLocked: r.locked[o] && lockedFirst.current === r.deliveryId,
    ready: r.locked[o],
    pick,
    send(a) {
      if (frozen) return
      if (a.type === 'call') send({ type: 'CHOOSE_ODD_EVEN', call: a.call, matchId: r.matchId })
      if (a.type === 'role') send({ type: 'CHOOSE_ROLE', role: a.role, matchId: r.matchId })
    },
    action(type) {
      send({ type, matchId: r.matchId })
    },
  }
  return (
    <>
      {setting && (
        <SetupDialog
          format={r.series.format}
          casual={r.mode === 'CASUAL'}
          close={() => setup(false)}
          change={(f) => {
            if (r.mode === 'CASUAL') setCasual(f)
            void leaveOnline(r.mode === 'CASUAL' ? 'queue' : 'create', f)
          }}
        />
      )}
      <MatchSurface
        match={match}
        sound={sound}
        dialog={dialog}
        show={show}
        home={() => void leaveOnline()}
        change={() => void leaveOnline('queue')}
      />
      {frozen && (
        <div className="reconnect" role="status">
          <div>
            <img src={ballIcon(0)} alt="" />
            <strong>
              {lost ? 'Connection lost. Trying to reconnect…' : 'Your opponent has disconnected.'}
            </strong>
            {lost && (
              <p>
                {grace > 0
                  ? 'Reconnect within ' + grace + 's to keep your seat.'
                  : 'Checking the match result…'}
              </p>
            )}
            {r.disconnects[o] && (
              <p>
                Waiting for {opponent.name} ·{' '}
                {Math.max(0, Math.ceil((r.disconnects[o] - now) / 1000))}s
              </p>
            )}
            <button onClick={() => show('exit')}>Exit match</button>
          </div>
        </div>
      )}
    </>
  )
}
