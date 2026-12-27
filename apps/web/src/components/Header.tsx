import { useStore } from 'zustand'
import { online } from '../features/multiplayer/client'
import { Mascot } from '../assets/mascots'
import { ChevronDown, CircleHelp, Github, Menu, Play, Volume2, VolumeX } from 'lucide-react'
import type { OpenPanel } from '../features/lobby/modes'

export function Header({
  sound,
  toggle,
  open,
}: {
  sound: boolean
  toggle: () => void
  open: OpenPanel
}) {
  const guest = useStore(online, (s) => s.player)
  return (
    <header className="topbar">
      <div className="top-inner flex items-center justify-between">
        <a className="brand inline-flex items-center" href="./" aria-label="One Wicket home">
          <img src="/ball.svg" alt="" />
          <span>One Wicket</span>
        </a>
        <nav className="main-nav" aria-label="Main">
          <a href="#play" aria-current="page">
            <Play size={15} fill="currentColor" />
            Play
          </a>
          <button onClick={() => open('rules')}>
            <CircleHelp size={18} strokeWidth={2.3} />
            How to play
          </button>
        </nav>
        <div className="account flex items-center">
          <a
            className="repo-link"
            href="https://github.com/abhix4/one-wicket"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="One Wicket on GitHub"
            title="View One Wicket on GitHub (opens in a new tab)"
          >
            <Github size={20} aria-hidden /> <span>GitHub</span>
          </a>
          <button
            className="speaker"
            data-audio-toggle
            aria-label="Sound"
            title={sound ? 'Mute sound' : 'Enable sound'}
            aria-pressed={sound}
            onClick={toggle}
          >
            {sound ? <Volume2 size={21} /> : <VolumeX size={21} />}
          </button>
          <span className="separator" />
          <button className="guest" aria-label="Guest profile" onClick={() => open('profile')}>
            <span className="avatar">
              <Mascot character={guest?.avatar ?? 'player'} />
            </span>
            <span className="guest-name">{guest?.name ?? 'Guest'}</span>
            <ChevronDown size={16} />
          </button>
          <button className="hamburger" aria-label="Open menu" onClick={() => open('menu')}>
            <Menu />
          </button>
        </div>
      </div>
    </header>
  )
}
