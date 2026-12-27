import type { Format } from '@one-wicket/game-engine'
import { Setup } from '../setup/Setup'
import { summary } from '../setup/format'
import { Kit } from './Kit'
import { ArrowRight, CirclePlay } from 'lucide-react'
import { m as motion } from 'motion/react'
import { modes, type OpenPanel } from './modes'

export function Choices({
  open,
  preview,
  format,
  setFormat,
}: {
  format: Format
  setFormat: (f: Format) => void
  open: OpenPanel
  preview: (index: number) => void
}) {
  return (
    <div className="choices">
      <div className="headline">
        <h1>
          <span>Six balls.</span> <span>One wicket.</span>
        </h1>
        <p>
          Pick 1–6. The batter scores their number.
          <br />
          If both picks match, the batter’s out.
        </p>
      </div>
      <motion.div
        className="match-list"
        id="play"
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.28 }}
      >
        {modes.map(({ name, id, description }, i) => {
          const option = (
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
              <Kit mode={id} />
              <span className="match-copy">
                <strong>{name}</strong>
                <span id={id + '-hint'}>{id === 'casual' ? summary(format) : description}</span>
              </span>
              {id !== 'casual' && <ArrowRight className="go" strokeWidth={2.45} />}
            </button>
          )
          return id === 'casual' ? (
            <div className="casual-wrap" key={id}>
              {option}
              <Setup format={format} change={setFormat} casual />
            </div>
          ) : (
            option
          )
        })}
        <button className="learn" onClick={() => open('rules')}>
          <CirclePlay size={19} /> How to play
        </button>
      </motion.div>
    </div>
  )
}
