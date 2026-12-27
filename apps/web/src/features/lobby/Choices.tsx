import { Mascot } from '../../assets/mascots'
import { ArrowRight, CircleHelp, LockKeyhole } from 'lucide-react'
import trophy from '../../assets/trophy.svg'
import { motion } from 'motion/react'
import { modes, type OpenPanel } from './modes'

export function Choices({ open, preview }: { open: OpenPanel; preview: (index: number) => void }) {
  return (
    <div className="choices">
      <div className="headline">
        <h1>
          Six balls.
          <svg className="rays" viewBox="0 0 59 58" aria-hidden>
            <path d="M2 31C3 24 8 4 14 4c5 0 3 7 1 10L6 33c-2 3-5 2-4-2M14 37C22 24 37 11 43 11c4 0 5 5 1 8L18 40c-4 3-6 1-4-3M22 47C37 41 53 37 55 44s-19 6-31 8c-5 1-6-3-2-5" />
          </svg>
          <br />
          <span>One wicket.</span>
        </h1>
        <p>
          Pick 1–6. The batter scores their pick.
          <br />
          Match it as the bowler and they’re out!
        </p>
      </div>
      <motion.div
        className="match-list"
        id="play"
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.28 }}
      >
        {modes.map(({ name, id, art, description }, i) => (
          <button
            key={id}
            className={'match ' + id}
            aria-label={name}
            aria-describedby={id + '-hint'}
            onPointerEnter={() => preview(i)}
            onPointerLeave={() => preview(-1)}
            onFocus={(e) => {
              if (e.currentTarget.matches(':focus-visible')) preview(i)
            }}
            onBlur={() => preview(-1)}
            onClick={() => {
              preview(-1)
              open(id)
            }}
          >
            <Mascot className="mode-icon" character={art} />
            <span className="match-copy">
              <strong>{name}</strong>
              <span id={id + '-hint'}>{description}</span>
            </span>
            <ArrowRight className="go" strokeWidth={2.45} />
          </button>
        ))}
        <div className="lobby-links">
          <button className="ranked" onClick={() => open('ranked')}>
            <img src={trophy} alt="" />
            Ranked Match
            <span>
              <LockKeyhole size={12} />
              Coming soon
            </span>
          </button>
          <button className="learn" onClick={() => open('rules')}>
            <CircleHelp size={17} /> How to play
          </button>
        </div>
      </motion.div>
    </div>
  )
}
