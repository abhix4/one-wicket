import type { modes } from './modes'

function Bat({ angle }: { angle: number }) {
  return (
    <g transform={'rotate(' + angle + ' 36 36)'}>
      <rect x="32" y="1" width="8" height="26" rx="2" fill="#e64532" />
      <path d="M32 7h8m-8 6h8" strokeWidth="1.8" />
      <path d="M26 68V26Q26 23 36 19Q46 23 46 26V68Q36 71 26 68Z" fill="#fff2c8" />
      <path d="M32 22 36 38 40 22M26 57H46V63H26Z" fill="#eaa447" strokeWidth="1.8" />
    </g>
  )
}

export function Kit({ mode }: { mode: (typeof modes)[number]['id'] }) {
  return (
    <svg
      className="mode-icon"
      viewBox="0 0 72 72"
      fill="none"
      stroke="var(--deep)"
      strokeWidth="3"
      strokeLinejoin="round"
      aria-hidden
    >
      {mode === 'friend' ? (
        <>
          <Bat angle={-46} />
          <Bat angle={46} />
        </>
      ) : (
        <>
          {mode === 'casual' ? (
            <>
              <path d="M6 25H22M2 32H16M8 39H12" strokeLinecap="round" />
              <Bat angle={42} />
            </>
          ) : (
            <g transform="translate(7 5) rotate(-6 24 32)" fill="#ffce55">
              {[0, 14, 28].map((x) => (
                <g key={x} transform={'translate(' + x + ' 0)'}>
                  <rect x="5" y="9" width="9" height="52" rx="3" />
                  <path d="M6 25H13" stroke="#c93d29" strokeWidth="7" />
                </g>
              ))}
              <path d="M6 4H28V10H6ZM31 6 44 0 47 6 34 12Z" fill="#ffefc6" />
            </g>
          )}
          <circle cx="53" cy="52" r="15" fill="#e73335" />
          <path
            d="M40 49Q53 47 57 39M45 62Q62 57 65 47"
            stroke="#fff1bf"
            strokeDasharray="3 2"
            strokeWidth="2"
          />
        </>
      )}
    </svg>
  )
}
