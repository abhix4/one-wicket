import { createPortal } from 'react-dom'
import { useState } from 'react'
import { SlidersHorizontal, ChevronRight } from 'lucide-react'
import type { Format } from '@one-wicket/game-engine'
import { agreement, conditional, summary, overLabel } from './format'
import Sheet from './Sheet'

type Options = { format: Format; change: (value: Format) => void; casual?: boolean }
export function Setup({ format, change, casual }: Options) {
  const [open, set] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label={casual ? 'Casual match setup' : 'Match setup'}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={casual ? 'casual-setup' : 'format-entry'}
        onClick={() => set(true)}
      >
        <SlidersHorizontal size={18} />
        {casual ? (
          <span>Match setup</span>
        ) : (
          <>
            <span>
              Match setup<small>{summary(format)}</small>
            </span>
            <ChevronRight size={20} />
          </>
        )}
      </button>
      {open && (
        <SetupDialog format={format} casual={casual} close={() => set(false)} change={change} />
      )}
    </>
  )
}
export function SetupDialog(props: Options & { close: () => void }) {
  return createPortal(<Sheet {...props} />, document.body)
}
export function Schedule({ format: f }: { format: Format }) {
  return (
    <div className="format-preview" data-testid="schedule">
      <strong>{summary(f)}</strong>
      <span>{agreement(f)}</span>
      {f.matches > 1 && (
        <ol aria-label="Match schedule">
          {f.overs.map((n, i) => (
            <li
              key={i}
              aria-label={
                'Match ' + (i + 1) + ', ' + overLabel(n) + (conditional(f, i) ? ', if needed' : '')
              }
            >
              <small>M{i + 1}</small>
              <b>{n}</b>
            </li>
          ))}
        </ol>
      )}
      {f.matches > 1 && (
        <small>
          Overs per match
          {f.finish === 'bestOf'
            ? ' · From match ' + (Math.floor(f.matches / 2) + 2) + ' if needed'
            : ''}
        </small>
      )}
    </div>
  )
}
