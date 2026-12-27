import { ArrowRight, Check, Copy, X } from 'lucide-react'
import { motion } from 'motion/react'
import { Suspense, lazy, useLayoutEffect, useRef, useState } from 'react'
import { RankItems } from '../features/lobby/Rankings'
import trophy from '../assets/trophy.svg'
import type { Sound } from '../lib/sound'
import { type OpenPanel, type Panel as PanelId } from '../features/lobby/modes'

const Editor = lazy(async () => ({
  default: (await import('../features/multiplayer/Editor')).Editor,
}))
const Rules = lazy(() => import('./Rules'))
const information = {
  About:
    'One Wicket is a new take on hand cricket, the schoolyard game of predicting what your friend will pick. Practice against a bot on this device. Play online as a guest or invite a friend. Rankings show sample data.',
  Privacy:
    'This browser saves your sound setting. You can also opt in to save practice wins and losses for each difficulty here. Online play uses a temporary guest cookie. Your opponent sees your nickname and avatar. Feedback stays on your device.',
  Terms:
    'Guest matches are unranked. The sample rankings are fictional. There are no prizes or purchases.',
}
function Feedback() {
  const [draft, write] = useState('')
  const [copied, mark] = useState(false)
  const text = useRef<HTMLTextAreaElement>(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(draft)
      mark(true)
    } catch {
      text.current?.select()
    }
  }
  return (
    <>
      <h2 id="panel-title">Feedback</h2>
      <p>
        What stood out? Copy your notes and share them with the person who sent you this preview.
      </p>
      <textarea
        aria-label="Your feedback"
        ref={text}
        rows={4}
        value={draft}
        onChange={(e) => {
          write(e.target.value)
          mark(false)
        }}
      />
      <button className="action" onClick={copy} disabled={!draft.trim()}>
        {copied ? (
          <>
            <Check size={18} />
            Copied
          </>
        ) : (
          <>
            <Copy size={18} /> Copy feedback
          </>
        )}
      </button>
    </>
  )
}
function Details({
  panel,
  open,
  close,
}: {
  panel: Exclude<PanelId, 'practice'>
  open: OpenPanel
  close: () => void
}) {
  if (panel === 'menu')
    return (
      <>
        <h2 id="panel-title">One Wicket</h2>
        <button className="menu-link" onClick={close}>
          Play
          <ArrowRight />
        </button>
        <button className="menu-link" onClick={() => open('rankings')}>
          Rankings
          <ArrowRight />
        </button>
        <button className="menu-link" onClick={() => open('rules')}>
          How to play
          <ArrowRight />
        </button>
      </>
    )
  if (panel === 'rankings')
    return (
      <>
        <h2 id="panel-title">World Rankings</h2>
        <p>Lobby preview · Sample players and ratings</p>
        <ol className="all-ranks">
          <RankItems />
        </ol>
      </>
    )
  if (panel === 'profile')
    return (
      <>
        <h2 id="panel-title">Guest profile</h2>
        <Suspense fallback={<p>Opening guest profile…</p>}>
          <Editor close={close} />
        </Suspense>
        <button className="menu-link" onClick={() => open('rules')}>
          How to play <ArrowRight size={18} />
        </button>
      </>
    )
  if (panel === 'Feedback') return <Feedback />
  if (panel === 'About' || panel === 'Terms' || panel === 'Privacy')
    return (
      <>
        <h2 id="panel-title">{panel}</h2>
        <p>{information[panel]}</p>
      </>
    )
  return (
    <>
      <img className="dialog-art" src={trophy} alt="" />
      <h2 id="panel-title">Ranked Match</h2>
      <p>Compete worldwide and climb the rankings.</p>
      <p className="notice">Matches aren’t available yet. Play a casual match online as a guest.</p>
      <button className="action" onClick={() => open('casual')}>
        Play Casual Match <ArrowRight size={18} />
      </button>
    </>
  )
}
export default function Panel({
  sound,
  panel,
  open,
  close,
}: {
  panel: Exclude<PanelId, 'practice'>
  open: OpenPanel
  close: () => void
  sound: Sound
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = dialog.current!
    const opener = document.activeElement
    el.showModal()
    return () => {
      el.close()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])
  useLayoutEffect(() => {
    dialog.current?.querySelector<HTMLButtonElement>('.close')?.focus({ preventScroll: true })
  }, [panel])
  return (
    <dialog
      className={panel === 'rules' ? 'how-to' : undefined}
      ref={dialog}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      onCancel={close}
      aria-labelledby="panel-title"
    >
      <motion.div
        className="panel"
        key={panel}
        initial={{ opacity: 0, y: 12, scale: 0.978 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.24 }}
      >
        <button className="close" onClick={close} aria-label="Close">
          <X size={20} />
        </button>
        {panel === 'rules' ? (
          <Suspense fallback={<h2 id="panel-title">How to play</h2>}>
            <Rules close={close} sound={sound} practice={() => open('practice')} />
          </Suspense>
        ) : (
          <Details panel={panel} open={open} close={close} />
        )}
      </motion.div>
    </dialog>
  )
}
