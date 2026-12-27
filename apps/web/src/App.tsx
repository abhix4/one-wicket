import { quickPlay, type Format } from '@one-wicket/game-engine'
import { useStore } from 'zustand'
import { lazy, Suspense, useEffect, useState } from 'react'
import { online, startOnline, monitor } from './features/multiplayer/client'
import './features/multiplayer/online.css'
import { Picker } from './features/practice/Picker'
import Practice from './features/practice/Practice'
import type { Difficulty } from './features/practice/bot'
import { Stadium } from './components/Stadium'
import { MotionConfig } from 'motion/react'
import { Header } from './components/Header'
import Panel from './components/Panel'
import { Choices } from './features/lobby/Choices'
import type { Destination, Panel as PanelId } from './features/lobby/modes'
import { useSound } from './lib/sound'
import Hero from './scenes/Hero'

const Online = lazy(async () => ({
  default: (await import('./features/multiplayer/Online')).Online,
}))

export default function App() {
  const [casual, setCasual] = useState(quickPlay)
  const [practiceFormat, setPracticeFormat] = useState(quickPlay)
  const [panel, setPanel] = useState<PanelId | null>(null)
  const screen = useStore(online, (s) => s.screen)
  useEffect(monitor, [])
  function open(panel: Destination | null) {
    if (panel === 'casual' || panel === 'friend') {
      setPanel(null)
      void startOnline(
        panel === 'casual' ? 'queue' : 'friend',
        '',
        panel === 'casual' ? casual : quickPlay(),
      )
    } else setPanel(panel)
  }
  const [preview, highlight] = useState(-1)
  const sound = useSound()
  const [level, play] = useState<Difficulty | null>(null)
  function start(level: Difficulty, format: Format) {
    setPracticeFormat(format)
    open(null)
    play(level)
  }
  if (screen)
    return (
      <MotionConfig reducedMotion="user">
        <Suspense
          fallback={
            <div className="lobby" role="status">
              Connecting…
            </div>
          }
        >
          <Online setCasual={setCasual} sound={sound} practice={() => open('practice')} />
        </Suspense>
      </MotionConfig>
    )
  if (level)
    return (
      <MotionConfig reducedMotion="user">
        <Practice format={practiceFormat} level={level} sound={sound} home={() => play(null)} />
      </MotionConfig>
    )
  return (
    <MotionConfig reducedMotion="user">
      <div
        className="lobby home"
        onClickCapture={(e) => {
          if (
            (e.target as HTMLElement).closest('button:not([data-audio-toggle],.hit,.how-to button)')
          )
            sound.tap()
        }}
      >
        <Header open={open} sound={sound.enabled} toggle={sound.toggle} />
        <main>
          <section className="stage" aria-label="Play hand cricket">
            <Stadium />
            <Choices format={casual} setFormat={setCasual} open={open} preview={highlight} />
            <Hero paused={panel !== null} preview={preview} bounce={sound.bounce} />
          </section>
        </main>
        <footer>
          <span>© {new Date().getFullYear()} One Wicket</span>
          <nav aria-label="More information">
            {(['About', 'Privacy', 'Terms', 'Feedback'] as const).map((title) => (
              <button key={title} onClick={() => open(title)}>
                {title}
              </button>
            ))}
          </nav>
        </footer>
        {panel === 'practice' ? (
          <Picker close={() => open(null)} play={start} />
        ) : (
          panel && <Panel sound={sound} panel={panel} open={open} close={() => open(null)} />
        )}
      </div>
    </MotionConfig>
  )
}
