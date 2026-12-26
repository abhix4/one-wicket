import { useStore } from 'zustand'
import { useEffect, useState } from 'react'
import { online, startOnline, monitor } from './features/multiplayer/client'
import { Online } from './features/multiplayer/Online'
import { Picker } from './features/practice/Picker'
import Practice from './features/practice/Practice'
import type { Difficulty } from './features/practice/bot'
import { Stadium } from './components/Stadium'
import { MotionConfig } from 'motion/react'
import { Header } from './components/Header'
import Panel from './components/Panel'
import { Choices } from './features/lobby/Choices'
import { Rankings } from './features/lobby/Rankings'
import type { Panel as PanelId } from './features/lobby/modes'
import { useSound } from './lib/sound'
import Hero from './scenes/Hero'

export default function App() {
  const [panel, setPanel] = useState<PanelId | null>(null)
  const screen = useStore(online, (s) => s.screen)
  useEffect(monitor, [])
  function open(panel: PanelId | null) {
    if (panel === 'casual' || panel === 'friend') {
      setPanel(null)
      void startOnline(panel === 'casual' ? 'queue' : 'friend')
    } else setPanel(panel)
  }
  const [preview, highlight] = useState(-1)
  const sound = useSound()
  const [level, play] = useState<Difficulty | null>(null)
  function start(level: Difficulty) {
    open(null)
    play(level)
  }
  if (screen)
    return (
      <MotionConfig reducedMotion="user">
        <Online sound={sound} practice={() => open('practice')} />
      </MotionConfig>
    )
  if (level)
    return (
      <MotionConfig reducedMotion="user">
        <Practice level={level} sound={sound} home={() => play(null)} />
      </MotionConfig>
    )
  return (
    <MotionConfig reducedMotion="user">
      <div
        className="lobby"
        onClickCapture={(e) => {
          if ((e.target as HTMLElement).closest('button:not([data-audio-toggle],.hit)')) sound.tap()
        }}
      >
        <Header open={open} sound={sound.enabled} toggle={sound.toggle} />
        <main>
          <section className="stage" aria-label="Play hand cricket">
            <Stadium />
            <Choices open={open} preview={highlight} />
            <Hero paused={panel !== null} preview={preview} bounce={sound.bounce} />
          </section>
          <Rankings open={open} />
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
          panel && <Panel panel={panel} open={open} close={() => open(null)} />
        )}
      </div>
    </MotionConfig>
  )
}
