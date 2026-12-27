import { ballIcon } from '../../assets/ballIcon'
import { useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Minus, Plus, RotateCcw, X } from 'lucide-react'
import { quickPlay, validFormat, type Format } from '@one-wicket/game-engine'
import { agreement, conditional, mixed, overLabel, summary } from './format'
import './setup.css'

const presets = [1, 2, 3, 5, 10, 20]
const counts = [1, 3, 5, 7] as const
function Stepper({
  label,
  value,
  update,
}: {
  label: string
  value: number
  update: (n: number) => void
}) {
  return (
    <div className="over-step">
      <button
        aria-label={'Decrease ' + label}
        disabled={value === 1}
        onClick={() => update(value - 1)}
      >
        <Minus size={17} />
      </button>
      <select aria-label={label} value={value} onChange={(e) => update(Number(e.target.value))}>
        {Array.from({ length: 20 }, (_, i) => (
          <option key={i} value={i + 1}>
            {i + 1}
          </option>
        ))}
      </select>
      <button
        aria-label={'Increase ' + label}
        disabled={value === 20}
        onClick={() => update(value + 1)}
      >
        <Plus size={17} />
      </button>
    </div>
  )
}
export default function Sheet({
  format,
  change,
  casual = false,
  close,
}: {
  format: Format
  change: (value: Format) => void
  casual?: boolean
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [f, set] = useState(format)
  const [expanded, expand] = useState(mixed(format))
  const [base, adjust] = useState(format.overs[0])
  const series = f.matches > 1
  const same = !mixed(f)
  useLayoutEffect(() => {
    const el = ref.current!
    const opener = document.activeElement
    el.showModal()
    el.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    return () => {
      el.close()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])
  function setCount(matches: Format['matches']) {
    if (matches === f.matches) return
    const overs = Array.from({ length: matches }, (_, i) => f.overs[i] ?? base)
    if (matches === 1) expand(false)
    if (overs.every((n) => n === overs[0])) adjust(overs[0])
    set({ matches, finish: matches === 1 ? 'bestOf' : f.finish, overs })
  }
  function apply(n: number) {
    adjust(n)
    set({ ...f, overs: f.overs.map(() => n) })
  }
  function update(i: number, n: number) {
    const overs = f.overs.map((x, j) => (i === j ? n : x))
    if (overs.every((v) => v === n)) adjust(n)
    set({ ...f, overs })
  }
  const spread = same
    ? 'Up to ' + f.overs[0] * 6 + ' balls per player per match'
    : 'Overs by match · ' + f.overs.join(' / ')
  return (
    <dialog
      ref={ref}
      aria-labelledby="setup-title"
      className="setup-sheet"
      onCancel={(event) => {
        // React also sends portal events to the practice dialog underneath.
        event.stopPropagation()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="setup-box">
        <header>
          <h2 tabIndex={-1} id="setup-title">
            Match setup
          </h2>
          <button aria-label="Close setup" onClick={close}>
            <X size={23} />
          </button>
        </header>
        <div className="setup-body" ref={body}>
          <div className="setup-banner" aria-live="polite">
            <img src={ballIcon(6)} alt="" />
            <div>
              <strong>{summary(f)}</strong>
              <span>{spread}</span>
            </div>
          </div>
          <fieldset>
            <legend>Matches</legend>
            <div className="format-options">
              {counts.map((n) => (
                <button key={n} aria-pressed={f.matches === n} onClick={() => setCount(n)}>
                  {n === 1 ? 'Single' : n}
                </button>
              ))}
            </div>
            {series && (
              <>
                <div className="finish-options">
                  {(['bestOf', 'all'] as const).map((mode) => (
                    <button
                      key={mode}
                      aria-pressed={f.finish === mode}
                      onClick={() => set({ ...f, finish: mode })}
                    >
                      <i />
                      {mode === 'bestOf' ? 'Best of' : 'Play all matches'}
                    </button>
                  ))}
                </div>
                <p>{agreement(f)}</p>
              </>
            )}
          </fieldset>
          <section>
            <div className="step-heading">
              <h3>Overs per innings</h3>
              <Stepper label="Overs per innings" value={base} update={apply} />
            </div>
            <div className="format-options presets">
              {presets.map((n) => (
                <button
                  key={n}
                  aria-label={overLabel(n)}
                  aria-pressed={same && f.overs[0] === n}
                  onClick={() => apply(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <p>6 balls per over. Both players get the same allowance and one wicket each.</p>
          </section>
          {series && (
            <section className="format-schedule">
              {!casual && (
                <button
                  className="customize"
                  aria-controls="match-list"
                  aria-expanded={expanded}
                  onClick={() => {
                    expand(!expanded)
                    if (!expanded)
                      requestAnimationFrame(() =>
                        body.current
                          ?.querySelector('.customize')
                          ?.scrollIntoView({ block: 'start' }),
                      )
                  }}
                >
                  <span>Customize each match</span>
                  <ChevronDown size={19} />
                </button>
              )}
              {expanded && !casual && (
                <button className="all-overs" onClick={() => apply(f.overs[0])}>
                  Apply to all <small>Use match 1’s {overLabel(f.overs[0])}</small>
                </button>
              )}
              <ol aria-label="Full schedule" id="match-list">
                {f.overs.map((n, i) => (
                  <li key={i}>
                    <span>
                      Match {i + 1}
                      {conditional(f, i) && <small>If needed</small>}
                    </span>
                    {expanded && !casual ? (
                      <Stepper
                        label={'Match ' + (i + 1) + ' overs'}
                        value={n}
                        update={(n) => update(i, n)}
                      />
                    ) : (
                      <b>{overLabel(n)}</b>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
        <div className="setup-actions">
          <button
            onClick={() => {
              set(quickPlay())
              expand(false)
              adjust(1)
              body.current?.scrollTo(0, 0)
            }}
          >
            <RotateCcw size={17} />
            Reset
          </button>
          <button
            className="confirm-format"
            disabled={!validFormat(f, casual)}
            onClick={() => {
              close()
              change(f)
            }}
          >
            <Check size={20} />
            Apply format
          </button>
        </div>
      </div>
    </dialog>
  )
}
