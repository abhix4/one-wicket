import type { Profile } from '@one-wicket/shared'
import './mascots.css'

export type Character = Profile['avatar'] | 'chotu' | 'sunny' | 'blaze'
export type Mood = 'idle' | 'thinking' | 'ready' | 'cheer' | 'surprise'

const ink = '#112a33'
const paper = '#fff9e5'
const rim = { stroke: paper, strokeWidth: 5, paintOrder: 'stroke' } as const

// Faces sit in the same local coordinates, even when the silhouettes differ.
function Face({ character, mood, y = 64 }: { character: Character; mood: Mood; y?: number }) {
  const happy = mood === 'cheer'
  const thinking = mood === 'thinking'
  const open = happy || character === 'ball' || character === 'chotu' || character === 'bat'
  const determined = mood === 'ready' || (character === 'blaze' && mood === 'idle')
  const dark = character === 'chotu'
  const color = dark ? '#a0f8de' : ink
  return (
    <g transform={'translate(60 ' + y + ')'}>
      <g className="mascot-face">
        {[-1, 1].map((side) => (
          <g key={side} transform={'scale(' + side + ' 1)'}>
            <ellipse
              cx="26"
              cy="10"
              rx="7.2"
              ry="4.1"
              fill={character === 'ball' ? '#ffad8e' : '#ff8190'}
            />
            <g transform="translate(16 0)">
              {happy || (character === 'sunny' && side === 1 && mood === 'idle') ? (
                <path d="M-7 2Q0-12 7 2" fill="none" stroke={color} strokeWidth="5.4" />
              ) : (
                <g className="mascot-eye">
                  <rect x="-6.6" y="-10.3" width="13.2" height="20.6" rx="6.6" fill={color} />
                  {!dark && <circle cx={-2 * side} cy="-5.8" r="2.45" fill="white" />}
                </g>
              )}
              {determined && <path d="M-7-9L6-14" fill="none" stroke={color} strokeWidth="4.4" />}
            </g>
          </g>
        ))}
        {thinking || mood === 'surprise' ? (
          <ellipse cx="0" cy="15" rx={thinking ? 4 : 6} ry={thinking ? 3.5 : 8} fill={color} />
        ) : open ? (
          <g>
            <path d="M-11 12Q0 10 11 12C11 29-11 29-11 12" fill={color} />
            <path d="M-7 21q7-8 14 0Q0 28-7 21" fill="#ff7388" />
            {character === 'bat' && <path d="M-10 12l4 6 2-6m8 0 2 6 4-6" fill="white" />}
          </g>
        ) : (
          <path
            d={determined ? 'M-7 13q8 7 16-2' : 'M-8 13q8 10 16 0'}
            fill="none"
            stroke={ink}
            strokeWidth="4.2"
          />
        )}
      </g>
    </g>
  )
}

function Feet({ color }: { color: string }) {
  return (
    <g fill={color} {...rim}>
      <ellipse cx="39" cy="103" rx="14" ry="9.5" transform="rotate(-12 39 103)" />
      <ellipse cx="81" cy="103" rx="14" ry="9.5" transform="rotate(12 81 103)" />
    </g>
  )
}

function Mitts({ color }: { color: string }) {
  return (
    <g fill={color} {...rim}>
      <path d="M29 64Q16 65 8 78C2 89 18 95 32 82Z" />
      <g className="mascot-wave">
        <path d="M90 63Q101 67 105 55C108 45 119 51 115 63Q111 81 90 83Z" />
      </g>
    </g>
  )
}

function Captain() {
  return (
    <>
      <Feet color="#167469" />
      <Mitts color="#1bc392" />
      <path
        {...rim}
        d="M16 73C16 41 34 21 61 21Q98 21 104 70Q110 105 60 105Q13 105 16 73"
        fill="#59e4af"
      />
      <path d="M16 71Q24 95 61 95T104 70Q110 105 60 105Q14 105 16 71" fill="#23bf93" />
      <g className="mascot-hat">
        <path
          {...rim}
          d="M18 42Q21 10 56 10Q86 10 94 35L104 39Q109 48 97 48L66 43L19 46Z"
          fill="#f84c47"
        />
        <path d="M56 10Q84 10 94 35L67 35Q68 20 56 10" fill="#dc3842" />
        <path d="M17 40Q59 26 102 37Q114 44 98 47Q48 40 18 47Z" fill={ink} />
        <path d="M48 16l3 6 7 1-5 4 1 6-6-3-6 3 1-6-5-4 7-1Z" fill={paper} />
      </g>
    </>
  )
}

function NightBat() {
  return (
    <>
      <g fill="#6952b5" {...rim}>
        <path d="M28 63Q15 49 3 56Q11 63 6 72Q20 67 19 82L34 84Z" />
        <path className="mascot-wave" d="M92 63Q105 45 117 51Q109 61 114 70Q100 67 101 82L86 84Z" />
      </g>
      <Feet color="#6952b5" />
      <path
        {...rim}
        d="M21 54Q9 12 20 11Q36 15 45 32Q60 27 75 32Q87 13 100 11Q112 11 99 54C117 124 3 124 21 54"
        fill="#b49afc"
      />
      <path fill="#f79ec8" d="M25 45Q18 19 22 20Q31 25 38 36ZM95 45Q102 19 98 20Q89 25 82 36Z" />
      <path d="M19 73C27 105 93 105 101 73C94 114 26 114 19 73" fill="#9670db" />
      <path d="M19 43Q59 26 101 43L99 52Q60 40 21 52Z" fill="#ffce55" />
      <path d="M24 47Q60 34 96 47" stroke={paper} strokeWidth="3.3" fill="none" />
    </>
  )
}

function CricketBall() {
  return (
    <>
      <Feet color="#b72e42" />
      <Mitts color="#ed4146" />
      <circle {...rim} cx="60" cy="59" r="46" fill="#ff625a" />
      <path d="M14 59Q27 94 60 94T106 59A46 46 0 0 1 14 59" fill="#ea3c48" />
      <path d="M14.4 53Q31 25 65 13.3A46 46 0 0 1 80 17.6Q34 32 14.6 66.4Z" fill="#ce3346" />
      <path
        d="M18 47Q34 25 62 15M17 62Q36 32 76 18.5"
        stroke={paper}
        strokeWidth="3.5"
        strokeDasharray="4 6"
        fill="none"
      />
    </>
  )
}

function Cup() {
  return (
    <>
      <g fill="none" stroke={paper} strokeWidth="16">
        <path d="M36 31H11Q5 64 37 67M84 31H109Q115 64 83 67" />
        <path stroke="#ffb136" strokeWidth="10" d="M36 31H11Q5 64 37 67M84 31H109Q115 64 83 67" />
      </g>
      <path {...rim} d="M48 81H72V95L85 102V108H35V102L48 95Z" fill="#e69629" />
      <rect {...rim} x="30" y="100" width="60" height="12" rx="5" fill="#4e6eaa" />
      <path {...rim} d="M21 21H99Q98 91 60 91Q22 91 21 21" fill="#ffcf52" />
      <path d="M21 21H99L98 36H22Z" fill="#f4a234" />
      <rect x="16" y="14" width="88" height="15" rx="7.5" fill="#ffe37a" {...rim} />
      <path d="M60 89Q35 70 42 94L60 90Q85 106 78 84Z" fill="#f45654" />
      <circle cx="60" cy="89" r="6" fill="#cb3744" />
    </>
  )
}

function Chotu() {
  return (
    <>
      <Feet color="#3683c9" />
      <g className="mascot-hat">
        <path d="M60 37V15" fill="none" stroke={ink} strokeWidth="6" />
        <circle cx="60" cy="14" r="9" fill="#ffb542" {...rim} />
      </g>
      <rect x="6" y="49" width="108" height="33" rx="13" fill="#2878ca" {...rim} />
      <rect x="16" y="27" width="88" height="76" rx="32" fill="#77d6ff" {...rim} />
      <rect x="23" y="42" width="74" height="48" rx="23" fill={ink} />
      <path d="M43 35H56" fill="none" stroke={paper} strokeWidth="5" />
    </>
  )
}

function Sunny() {
  return (
    <>
      <Feet color="#ed8044" />
      <path
        {...rim}
        fill="#ff922d"
        d="M44 21Q60-8 76 21Q104 11 99 40Q123 48 104 68Q119 94 90 94Q83 115 60 101Q34 114 30 94Q2 94 16 68Q-3 48 21 40Q16 11 44 21Z"
      />
      <circle cx="60" cy="63" r="39" fill="#ffe47c" />
      <path d="M22 48Q60 34 98 48L95 39Q60 23 25 39Z" fill="#8451cb" />
      <path d="M27 42Q60 29 93 42" fill="none" stroke={paper} strokeWidth="3" />
    </>
  )
}

function Blaze() {
  return (
    <>
      <Feet color="#a52d46" />
      <Mitts color="#fa5346" />
      <path
        {...rim}
        d="M60 106C18 106 5 72 25 36Q28 51 36 47Q29 25 61 5Q58 23 78 36Q88 30 85 21C115 55 111 106 60 106"
        fill="#f64541"
      />
      <path
        d="M60 100C18 100 23 69 39 50Q48 61 58 32L78 53L85 46C106 82 84 100 60 100"
        fill="#ff9e48"
      />
      <path d="M48 97q7-5 13-11q0 7 10 11" fill="#ffdb54" />
    </>
  )
}

const cast = {
  player: Captain,
  bat: NightBat,
  ball: CricketBall,
  cup: Cup,
  chotu: Chotu,
  sunny: Sunny,
  blaze: Blaze,
}
const eyes = { player: 63, bat: 63, ball: 56, cup: 51, chotu: 61, sunny: 61, blaze: 65 }

function Figure({ character, mood }: { character: Character; mood: Mood }) {
  const Body = cast[character]
  return (
    <g data-character={character} data-mood={mood} className="mascot-figure">
      <Body />
      <Face character={character} mood={mood} y={eyes[character]} />
    </g>
  )
}

export function Mascot({
  character,
  mood = 'idle',
  className = '',
}: {
  character: Character | 'friends'
  mood?: Mood
  className?: string
}) {
  return (
    <svg
      className={'mascot ' + className}
      aria-hidden="true"
      viewBox="0 0 120 120"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {character === 'friends' ? (
        <>
          <g transform="translate(46 10) rotate(10 36 36) scale(.62)">
            <Figure character="bat" mood="idle" />
          </g>
          <g transform="translate(-3 35) rotate(-10 40 40) scale(.68)">
            <Figure character="ball" mood="cheer" />
          </g>
        </>
      ) : (
        <Figure character={character} mood={mood} />
      )}
    </svg>
  )
}
