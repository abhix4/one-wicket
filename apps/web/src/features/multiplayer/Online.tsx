import { ballIcon } from '../../assets/ballIcon'
import { quickPlay, type Format } from '@one-wicket/game-engine'
import { Schedule, Setup } from '../setup/Setup'
import { isQuick, overLabel, summary } from '../setup/format'
import { useState, useEffect } from 'react'
import { useStore } from 'zustand'
import { ArrowRight, Check, Clock3, Copy, Share2, X, Pencil, Bot, Users } from 'lucide-react'
import { errors, codeSchema, timing, type Player } from '@one-wicket/shared'
import type { Sound } from '../../lib/sound'
import { online, startOnline, leaveOnline, retryOnline } from './client'
import { OnlineGame } from './OnlineGame'
import { Popover } from '../practice/Picker'
import { Editor } from './Editor'
import { Kit } from '../lobby/Kit'
import { Mascot } from '../../assets/mascots'

function Avatar({ player }: { player: Player | null }) {
  return (
    <div className="competitor">
      <div className={'avatar-frame' + (!player ? ' empty' : '')}>
        {player ? <Mascot character={player.avatar} /> : '?'}
      </div>
      <strong>{player?.name ?? 'Your friend'}</strong>
    </div>
  )
}
function Spinner() {
  return (
    <div className="orb">
      <img src={ballIcon(0)} alt="" />
    </div>
  )
}
function duration(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

function Invite({ code, seconds }: { code: string; seconds: number }) {
  const [copied, confirm] = useState<'code' | 'link' | null>(null)
  const [manual, show] = useState('')
  const url = new URL('/room/' + code, location.origin).href
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => confirm(null), 2400)
    return () => clearTimeout(timer)
  }, [copied])
  async function copy(kind: 'code' | 'link') {
    const value = kind === 'code' ? code : url
    try {
      await navigator.clipboard.writeText(value)
      confirm(kind)
      show('')
    } catch {
      confirm(null)
      show(value)
    }
  }
  return (
    <>
      <button
        className="invite-code"
        aria-label={'Copy room code ' + code}
        onClick={() => copy('code')}
      >
        <span>
          {copied === 'code' ? (
            <>
              <Check size={15} /> Code copied
            </>
          ) : (
            <>
              <Copy size={14} /> Room code
            </>
          )}
        </span>
        <strong>{code}</strong>
      </button>
      <div className="sharing">
        <button onClick={() => copy('link')}>
          {copied === 'link' ? (
            <>
              <Check size={18} /> Link copied
            </>
          ) : (
            <>
              <Copy size={18} /> Copy link
            </>
          )}
        </button>
        {typeof navigator.share === 'function' && (
          <button
            onClick={() => void navigator.share({ title: 'Play One Wicket', url }).catch(() => {})}
          >
            <Share2 size={18} />
            Share
          </button>
        )}
      </div>
      <span className="sr-only" role="status">
        {copied && (copied === 'code' ? 'Code copied' : 'Link copied')}
      </span>
      {manual && (
        <label className="manual-copy">
          Select and copy your invite
          <input
            key={manual}
            value={manual}
            readOnly
            autoFocus
            onFocus={(e) => e.target.select()}
            onClick={(e) => e.currentTarget.select()}
          />
        </label>
      )}
      <small className="expiry">
        <Clock3 size={15} /> Invite expires in <time>{duration(seconds)}</time>
      </small>
    </>
  )
}

function roomCode(value: string) {
  const text = value.trim()
  if (text.includes('/')) {
    try {
      const url = new URL(text, location.origin)
      const code = url.pathname.match(/^\/room\/([^/]+)\/?$/)?.[1]
      if (url.origin === location.origin && code) return code.toUpperCase()
    } catch {
      // Keep the input editable so the player can correct an incomplete link.
    }
    return text
  }
  return text.replace(/[\s-]/g, '').toUpperCase()
}
function Friends({ invite, player }: { invite: string; player: Player }) {
  const [code, write] = useState(invite)
  const { format, inviteId } = useStore(online)
  const [choice, select] = useState(format)
  const [invalid, mark] = useState(false)
  const [editing, edit] = useState(false)
  return (
    <>
      <div className="friend-art" aria-hidden>
        <Kit mode="friend" />
      </div>
      <h1>{invite ? 'You’re invited!' : 'Play a Friend'}</h1>
      <button className="identity" onClick={() => edit(true)}>
        <Mascot character={player.avatar} />
        {player.name}
        <Pencil size={15} />
      </button>
      {invite ? (
        <>
          <Schedule format={format} />
          <label className="invite-label">
            Room code <input aria-label="Room code" readOnly value={invite} />
          </label>
          <button
            className="gold-button"
            disabled={!inviteId}
            onClick={() => void startOnline('room', invite, format, inviteId)}
          >
            Accept &amp; play <ArrowRight size={20} />
          </button>
          <button className="sub-action" onClick={() => void leaveOnline()}>
            Leave
          </button>
        </>
      ) : (
        <>
          <Setup format={choice} change={select} />
          <button className="gold-button" onClick={() => void startOnline('create', '', choice)}>
            <Users size={21} />
            Create room
          </button>
          <div className="or">or join a room</div>
        </>
      )}
      {!invite && (
        <form
          className="join-code"
          onSubmit={(e) => {
            e.preventDefault()
            if (!codeSchema.safeParse(code).success) {
              mark(true)
              e.currentTarget.querySelector('input')?.focus()
              return
            }
            void startOnline('invite', code)
          }}
        >
          <input
            aria-label="Room code"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={invalid}
            aria-describedby={invalid ? 'join-error' : undefined}
            enterKeyHint="go"
            placeholder="Code or link"
            value={code}
            onChange={(e) => {
              write(roomCode(e.target.value))
              mark(false)
            }}
          />
          <button aria-label="Join room">
            Join <ArrowRight size={18} />
          </button>
        </form>
      )}
      {invalid && (
        <p className="join-error" id="join-error" role="alert">
          Enter an eight-character room code or paste an invite link.
        </p>
      )}
      {editing && (
        <Popover title="Guest profile" close={() => edit(false)}>
          <h2>Guest profile</h2>
          <Editor close={() => edit(false)} />
        </Popover>
      )}
    </>
  )
}
export function Online({
  sound,
  practice,
  setCasual,
}: {
  setCasual: (f: Format) => void
  sound: Sound
  practice: () => void
}) {
  const { status, room: r, player, error, code, since, offset, format, lostAt } = useStore(online)
  const [time, tick] = useState(Date.now)
  const now = Math.max(time, Date.now()) + offset
  const elapsed = Math.max(0, Math.floor((now - since) / 1000))
  const game = !error && r && (r.status === 'PLAYING' || r.status === 'COMPLETE')
  const [confirm, setConfirm] = useState(false)
  const starting = !!r && r.status === 'STARTING' && r.series.format.matches > 1 && !error
  const grace =
    r && lostAt
      ? Math.max(
          0,
          Math.ceil((lostAt + offset + Math.min(timing.grace, r.pauseLeft[r.seat]) - now) / 1000),
        )
      : 0
  const home = () => (starting ? setConfirm(true) : void leaveOnline())
  function switchToPractice() {
    home()
    practice()
  }
  const invalidRoom = error === 'MISSING' || error === 'EXPIRED' || error === 'FULL'
  const cadence =
    status === 'IN_GAME' || r?.remaining != null
      ? 160
      : status === 'RECONNECTING' ||
          status === 'SEARCHING' ||
          r?.status === 'STARTING' ||
          r?.status === 'WAITING' ||
          r?.offer != null
        ? 500
        : 0
  useEffect(() => {
    if (!cadence) return
    const timer = setInterval(() => tick(Date.now()), cadence)
    return () => clearInterval(timer)
  }, [cadence])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !game) home()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [game, starting])
  if (game && !confirm)
    return (
      <OnlineGame
        key={r.matchId}
        setCasual={setCasual}
        room={r}
        sound={sound}
        now={now}
        lost={status === 'RECONNECTING'}
      />
    )
  const found = r?.status === 'STARTING'
  return (
    <div
      className="lobby game online"
      data-status={status}
      onClickCapture={(e) => {
        if ((e.target as Element).closest('button')) sound.tap()
      }}
    >
      {confirm && (
        <Popover title="Leave this series?" close={() => setConfirm(false)}>
          <h2>Leave this series?</h2>
          <p>Leaving now concedes the series. Completed scores will be kept.</p>
          <button className="action" onClick={() => setConfirm(false)}>
            Keep playing
          </button>
          <button className="leave" onClick={() => void leaveOnline()}>
            Concede series
          </button>
        </Popover>
      )}
      <header className="topbar">
        <div className="top-inner match-bar">
          <div className="brand inline-flex items-center">
            <img src="/ball.svg" alt="" />
            <span>One Wicket</span>
          </div>
          <button className="exit" aria-label="Close" onClick={home}>
            <X size={18} />
          </button>
        </div>
      </header>
      <main className="practice-field">
        <section className="center-scene pairing" key={status}>
          {error ? (
            <>
              <img className="friend-art" src={ballIcon(0)} alt="" />
              <h1>{errors[error]}</h1>
              {invalidRoom ? (
                <button className="gold-button" onClick={() => void startOnline('friend')}>
                  Enter another code
                </button>
              ) : (
                error !== 'REPLACED' && (
                  <button className="gold-button" onClick={retryOnline}>
                    Try again
                  </button>
                )
              )}
              {error === 'UNAVAILABLE' && (
                <button className="sub-action" onClick={switchToPractice}>
                  <Bot size={19} /> Practice with Bot
                </button>
              )}
              <button className="sub-action" onClick={home}>
                Return to lobby
              </button>
            </>
          ) : status === 'RECONNECTING' ? (
            <>
              <Spinner />
              <h1>Connection lost. Trying to reconnect…</h1>
              {r?.status === 'STARTING' && (
                <p role="status">
                  {grace
                    ? 'Reconnect within ' + grace + 's to keep your seat.'
                    : 'Checking the match result…'}
                </p>
              )}
              <button className="sub-action" onClick={home}>
                Return to lobby
              </button>
            </>
          ) : r ? (
            <>
              <p className="kicker">{r.mode === 'CASUAL' ? 'Casual match' : 'Friend match'}</p>
              <h1>
                {found
                  ? r.series.index > 0
                    ? 'Next match!'
                    : 'Match found!'
                  : r.players[1]
                    ? 'Getting ready…'
                    : 'Waiting for your friend…'}
              </h1>
              {found ? (
                <span className="format-note">
                  {r.series.format.matches > 1
                    ? 'Match ' +
                      (r.series.index + 1) +
                      ' of ' +
                      r.series.format.matches +
                      ' · ' +
                      overLabel(r.series.format.overs[r.series.index]) +
                      ' each'
                    : summary(format)}
                </span>
              ) : (
                <Schedule format={format} />
              )}
              <div className="versus-row">
                <Avatar player={r.players[0]} />
                <div>{r.players[1] ? <i>VS</i> : <Spinner />}</div>
                <Avatar key={r.players[1]?.id} player={r.players[1]} />
              </div>
              {found && r.remaining !== null ? (
                <p>
                  Your opponent has disconnected.{' '}
                  {Math.max(
                    0,
                    Math.ceil(((r.disconnects[0] ?? r.disconnects[1] ?? now) - now) / 1000),
                  )}
                  s
                </p>
              ) : found ? (
                <p className="starting">
                  Toss starts in <b>{Math.max(1, Math.ceil((r.deadline! - now) / 1000))}</b>
                </p>
              ) : (
                !r.players[1] && (
                  <Invite
                    code={r.code}
                    seconds={Math.max(0, Math.ceil(((r.deadline ?? now) - now) / 1000))}
                  />
                )
              )}
              {!found && (
                <button className="sub-action" onClick={home}>
                  Leave room
                </button>
              )}
            </>
          ) : status === 'SEARCHING' && player ? (
            <>
              <p className="kicker">Casual match</p>
              <Spinner />
              <h1>Finding your opponent…</h1>
              <span className="format-note">{summary(format)}</span>
              <p className="waiting-time" role="timer">
                <Clock3 size={21} /> {duration(elapsed)}
              </p>
              <div className="identity">
                <Mascot character={player.avatar} />
                {player.name}
              </div>
              {!isQuick(format) && elapsed >= 8 && (
                <button
                  className="switch-quick"
                  onClick={() => {
                    const quick = quickPlay()
                    setCasual(quick)
                    void leaveOnline('queue', quick)
                  }}
                >
                  Switch to Quick play
                </button>
              )}
              <button className="cancel-search" onClick={home}>
                <X size={18} /> Cancel
              </button>
              <button className="gold-button" onClick={switchToPractice}>
                <Bot size={19} />
                Practice with Bot
              </button>
            </>
          ) : status === 'CONNECTED' && player ? (
            <Friends player={player} invite={code} />
          ) : (
            <>
              <Spinner />
              <p>Connecting…</p>
            </>
          )}
        </section>
      </main>
    </div>
  )
}
