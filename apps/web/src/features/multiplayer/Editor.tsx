import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { profileSchema, errors, type Profile } from '@one-wicket/shared'
import { edit, guest, online } from './client'
import { avatars } from './avatar'
import { Mascot } from '../../assets/mascots'

export function Editor({ close }: { close: () => void }) {
  const [profile, set] = useState<Profile | undefined>(online.getState().player)
  const portrait = useRef<HTMLDivElement>(null)
  const [saving, setSaving] = useState(false)
  const [error, warn] = useState('')
  useEffect(() => {
    if (!profile)
      void guest()
        .then((d) => set(d.player))
        .catch(() => warn(errors.UNAVAILABLE))
  }, [profile])
  if (!profile) return <p>{error || 'Opening guest profile…'}</p>
  return (
    <form
      className="guest-edit"
      onPointerMove={(e) => {
        const target = portrait.current
        if (!target || e.pointerType === 'touch') return
        const bounds = target.getBoundingClientRect()
        const x = e.clientX - bounds.left - bounds.width / 2
        const y = e.clientY - bounds.top - bounds.height / 2
        const radius = Math.max(75, Math.hypot(x, y))
        target.style.setProperty('--look-x', (4 * x) / radius + 'px')
        target.style.setProperty('--look-y', (3 * y) / radius + 'px')
      }}
      onPointerLeave={() => {
        portrait.current?.style.removeProperty('--look-x')
        portrait.current?.style.removeProperty('--look-y')
      }}
      onSubmit={async (e) => {
        e.preventDefault()
        if (saving) return
        const result = profileSchema.safeParse({ name: profile.name, avatar: profile.avatar })
        if (!result.success) return warn(errors.NAME)
        try {
          setSaving(true)
          await edit(result.data)
          close()
        } catch {
          setSaving(false)
          warn(errors.UNAVAILABLE)
        }
      }}
    >
      <div className="mascot-stage">
        <div ref={portrait}>
          <Mascot key={profile.avatar} character={profile.avatar} />
        </div>
        <span>
          Your mascot
          <strong aria-live="polite">{avatars[profile.avatar]}</strong>
        </span>
      </div>
      <div className="portraits" role="group" aria-label="Choose your mascot">
        {(Object.keys(avatars) as Profile['avatar'][]).map((a) => (
          <button
            key={a}
            type="button"
            disabled={saving}
            aria-label={'Choose ' + a}
            title={avatars[a]}
            aria-pressed={profile.avatar === a}
            onClick={() => set({ ...profile, avatar: a })}
          >
            <Mascot character={a} />
            {profile.avatar === a && <Check size={21} strokeWidth={3} />}
          </button>
        ))}
      </div>
      <label>
        Display name
        <input
          value={profile.name}
          disabled={saving}
          aria-invalid={error === errors.NAME}
          aria-describedby={error ? 'profile-error' : undefined}
          maxLength={14}
          autoComplete="off"
          onChange={(e) => {
            warn('')
            set({ ...profile, name: e.target.value })
          }}
        />
      </label>
      {error && (
        <p id="profile-error" role="alert">
          {error}
        </p>
      )}
      <button className="action" disabled={saving}>
        {saving ? 'Saving…' : 'Save profile'}
      </button>
    </form>
  )
}
