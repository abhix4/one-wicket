export function CricketBat() {
  return (
    <svg
      className="hero-bat"
      viewBox="0 0 120 460"
      fill="none"
      stroke="#092f2a"
      strokeWidth="5"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="44" y="10" width="32" height="181" rx="9" fill="#c0412c" />
      <path d="M63 11H73V159H63Z" stroke="none" fill="#792e27" />
      <g strokeWidth="3">
        {[28, 43, 58, 73, 88, 103, 118].map((y) => (
          <path d={'M45 ' + y + 'l30 8'} key={y} />
        ))}
      </g>
      <rect x="38" y="4" width="44" height="17" rx="8" fill="#fff1bd" />
      <path
        d="M43 127H77V148Q79 162 101 168Q114 172 114 196V432Q114 448 93 451H24Q6 450 6 432V196Q6 172 19 168Q41 162 43 148Z"
        fill="#f6ad4c"
      />
      <path
        d="M78 155Q76 171 96 179V435Q95 450 79 450H22Q6 449 6 433V196Q6 172 19 168Q41 162 43 148Z"
        fill="#ffe9ad"
      />
      <path d="M44 140 60 221 76 140Z" fill="#fff5cb" strokeWidth="3" />
      <path d="M18 185V389" stroke="#fff2bc" strokeWidth="7" strokeLinecap="round" />
      <path d="M7 224 52 249 95 224V277L52 302 7 277Z" fill="#f84c47" />
      <path d="M8 241 52 266 94 241V254L52 280 8 255Z" fill="#fff9e5" stroke="none" />
    </svg>
  )
}
