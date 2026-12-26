import { Mascot } from '../../assets/mascots'
import { loadStats, saveStats } from './stats'
import { ArrowRight, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { levels, opponents } from './opponents'
import type { Difficulty } from './bot'
import './practice.css'

export function Popover({
  close,
  children,
  title,
}: {
  close: () => void
  children: ReactNode
  title: string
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
  return (
    <dialog
      className="practice-dialog"
      ref={dialog}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <motion.div
        className="panel"
        initial={{ scale: 0.96, opacity: 0, y: 8 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
      >
        <button className="close" aria-label="Close" onClick={close}>
          <X size={19} />
        </button>
        {children}
      </motion.div>
    </dialog>
  )
}
export function Picker({ close, play }: { close: () => void; play: (level: Difficulty) => void }) {
  const [stats, setStats] = useState(loadStats)
  const [blocked, setBlocked] = useState(false)
  function toggleStats() {
    const next = { ...stats, enabled: !stats.enabled }
    if (saveStats(next)) setStats(next)
    else setBlocked(true)
  }
  return (
    <Popover close={close} title="Practice with Bot">
      <h2>Practice with Bot</h2>
      <p>Choose your difficulty</p>
      <div className="levels">
        {levels.map((level) => {
          const bot = opponents[level]
          const total = stats.enabled && stats.totals[level]
          return (
            <button
              className="difficulty"
              key={level}
              onClick={() => play(level)}
              aria-label={level}
            >
              <Mascot character={bot.character} />
              <span>
                <strong>
                  {level}
                  {total && (
                    <small className="practice-total">
                      {total.wins}W · {total.losses}L
                    </small>
                  )}
                </strong>
                <small>{bot.note}</small>
              </span>
              <ArrowRight size={21} />
            </button>
          )
        })}
      </div>
      <label className="remember">
        <input type="checkbox" checked={stats.enabled} disabled={blocked} onChange={toggleStats} />
        {blocked ? 'Device storage is unavailable' : 'Track wins and losses on this device'}
      </label>
    </Popover>
  )
}
