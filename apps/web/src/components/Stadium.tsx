import { memo } from 'react'

// The floodlight heads keep their proportions as the stands stretch around the pitch.
function Floodlights({ side }: { side: 'left' | 'right' }) {
  return (
    <svg className={'floodlights ' + side} viewBox="0 0 160 430" fill="none">
      <path d="M60 900 73 76H86L105 900" fill="#103959" />
      <path d="M62 900 74 79H78L72 900" fill="#387197" />
      <path
        d="M46 64 51 91Q55 104 78 104H95Q111 104 115 90L119 64"
        stroke="#103959"
        strokeWidth="7"
      />
      <path d="M19 65 619 750 950 313 145 20Z" fill="url(#stadium-beam)" />
      <g transform="rotate(-13 80 51)">
        <rect x="5" y="16" width="150" height="76" rx="9" fill="#112f4a" />
        <rect
          x="6"
          y="12"
          width="148"
          height="73"
          rx="8"
          fill="#458296"
          stroke="#112f4a"
          strokeWidth="5"
        />
        <rect x="12" y="18" width="136" height="61" rx="4" fill="#fff5ac" />
        {Array.from({ length: 21 }, (_, i) => (
          <rect
            key={i}
            x={15 + 19 * (i % 7)}
            y={21 + 19 * Math.floor(i / 7)}
            width="16"
            height="16"
            rx="3"
            fill="#fffef0"
            stroke="#eaca77"
            strokeWidth="1.5"
          />
        ))}
        <ellipse cx="80" cy="50" rx="185" ry="155" fill="url(#stadium-halo)" />
      </g>
    </svg>
  )
}

// One reusable section of supporters. Keep the pattern fixed between renders.
function Crowd() {
  const colors = [
    '#9ce4de',
    '#76adaf',
    '#4c84a4',
    '#ffd579',
    '#2a678c',
    '#ff8c79',
    '#448ba7',
    '#c1acfb',
  ]
  return (
    <pattern id="stadium-crowd" width="131" height="55" patternUnits="userSpaceOnUse">
      {Array.from({ length: 48 }, (_, i) => {
        const row = Math.floor(i / 12)
        const n = (i * 97 + i * i * 41) % 113
        return (
          <path
            key={i}
            d={
              'M' +
              (4 + 10.85 * (i % 12) + (row % 2) * 3 + (n % 3)) +
              ' ' +
              (6 + row * 13.75 + (n % 5)) +
              'v' +
              (2 + (n % 4))
            }
            stroke={colors[n % colors.length]}
            strokeWidth={5 + (n % 3)}
            strokeLinecap="round"
          />
        )
      })}
    </pattern>
  )
}

function Grandstand() {
  return (
    <svg className="grandstand" viewBox="0 0 1600 900" preserveAspectRatio="none" fill="none">
      <defs>
        <Crowd />
        <linearGradient id="stadium-beam" x2=".48" y2=".57">
          <stop stopColor="#fffab5" stopOpacity=".24" />
          <stop offset=".9" stopColor="#c4f6ff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="stadium-halo">
          <stop stopColor="#fff5b9" stopOpacity=".48" />
          <stop offset="1" stopColor="#a5ddff" stopOpacity="0" />
        </radialGradient>
        <pattern id="stadium-windows" width="52" height="18" patternUnits="userSpaceOnUse">
          <path d="M0 0H38V18H0Z" fill="#579bb0" />
          <path d="M0 0H19V18H0Z" fill="#8bd6d7" />
        </pattern>
        <pattern id="stadium-boards" width="290" height="60" patternUnits="userSpaceOnUse">
          <rect width="290" height="60" fill="#ffcd56" />
          <path d="M10 0H105L79 60H-16ZM190 0H284L258 60H164Z" fill="#fa6459" />
          <path d="M106 0H187L161 60H80Z" fill="#96ece0" />
        </pattern>
        <path id="stadium-upper" d="M-40 329Q500 508 1030 410T1640 276V486Q834 552-40 489Z" />
        <path id="stadium-lower" d="M-40 488Q805 541 1640 476V660H-40Z" />
        <path id="stadium-grass" d="M-40 664C188 534 1395 517 1640 646V920H-40Z" />
      </defs>
      <g fill="#245883">
        <use href="#stadium-upper" />
        <use href="#stadium-lower" />
      </g>
      <g opacity=".78">
        <use href="#stadium-upper" fill="url(#stadium-crowd)" />
        <use href="#stadium-lower" fill="url(#stadium-crowd)" />
      </g>
      {/* Radial aisles, the shaded roof and its sail supports. */}
      <path
        d="M28 331 138 646M226 388 308 624M419 407 470 601M595 430 620 580M754 434 765 580M908 421 905 579M1064 402 1038 581M1227 374 1170 595M1391 348 1306 611M1567 305 1444 626"
        stroke="#123b61"
        strokeWidth="15"
      />
      <path d="M-40 313Q500 492 1030 394T1640 260L1640 352Q846 548-40 381Z" fill="#103656" />
      <path d="M-40 360Q849 535 1640 330" stroke="#4386a0" strokeWidth="13" />
      <path d="M-40 345Q849 527 1640 315" stroke="#9adad5" strokeWidth="6" />
      <path
        d="M-40 348Q849 529 1640 318L1640 220Q1545 314 1420 287Q1329 349 1226 329Q1137 388 1038 363Q950 412 861 390Q788 425 700 400Q627 422 539 395Q447 412 366 375Q272 396 177 340Q67 364-40 274Z"
        fill="#5fa3b8"
      />
      <path
        d="M-40 348 177 340 158 389ZM158 389 366 375 353 410ZM353 410 539 395 534 424ZM534 424 700 400 697 431ZM697 431 861 390 868 433ZM868 433 1038 363 1054 423ZM1054 423 1226 329 1254 400ZM1254 400 1420 287 1462 363ZM1462 363 1640 220 1640 318Z"
        fill="#397899"
      />
      <path
        d="M-40 274Q67 364 177 340Q272 396 366 375Q447 412 539 395Q627 422 700 400Q788 425 861 390Q950 412 1038 363Q1137 388 1226 329Q1329 349 1420 287Q1545 314 1640 220"
        stroke="#9addd7"
        strokeWidth="6"
      />
      {[
        [700, 400],
        [861, 390],
        [1038, 363],
        [1420, 287],
      ].map(([x, y], i) => (
        <g className="pennant" transform={'translate(' + x + ' ' + y + ')'} key={x}>
          <path d="M0 4V-54" stroke="#16466a" strokeWidth="4" />
          <path
            d="M-1-54C14-62 26-46 45-53L41-31C26-25 13-38-1-32Z"
            fill={['#ff7165', '#ffce55', '#abecd7', '#ff7165'][i % 4]}
          />
        </g>
      ))}
      {/* Club level, ribbon board and pitch boundary. */}
      <path d="M-40 416Q793 553 1640 392V472Q809 556-40 487Z" fill="#0f304f" />
      <path d="M-40 422Q793 557 1640 398" stroke="#4588a3" strokeWidth="10" />
      <path d="M-40 447Q803 558 1640 432" stroke="url(#stadium-windows)" strokeWidth="13" />
      <path d="M-40 477Q799 562 1640 463" stroke="#356590" strokeWidth="24" />
      <path d="M-40 477Q799 562 1640 463" stroke="#78b5c1" strokeWidth="5" />
      <path d="M-40 488Q799 573 1640 474" stroke="#102f4b" strokeWidth="8" />
      <use href="#stadium-grass" fill="#116f59" stroke="#133a49" strokeWidth="71" />
      <use href="#stadium-grass" stroke="url(#stadium-boards)" strokeWidth="50" />
      <use href="#stadium-grass" fill="#139362" stroke="#0a3c43" strokeWidth="9" />
      <path d="M-40 695C188 552 1395 535 1640 677" stroke="#d4f5ba" strokeWidth="6" />
      <path d="M0 774Q653 576 1600 696V900H0Z" fill="#0c825b" />
      <path d="M-40 879Q759 616 1640 774V900H-40Z" fill="#116f56" />
      <path d="M289 900Q999 701 1600 869V900Z" fill="#106456" />
      <path
        d="M546 648 0 856V757ZM735 611 185 900H0ZM857 614 598 900H364ZM1243 615 1600 846V900H1534ZM1383 635 1600 705V759Z"
        fill="#80d86d"
        opacity=".17"
      />
      <path
        d="M617 841Q240 727 696 663M1308 669Q1658 724 1393 819"
        stroke="#8bdaa0"
        strokeWidth="4"
        strokeDasharray="19 15"
      />
      <path d="M0 888Q788 743 1600 890V900H0Z" fill="var(--field)" />
      <g fill="#79c582">
        <path d="M587 794l-8-17 11 9 8-18 1 26zm26-58-5-11 8 7 6-13-1 17zm818 111-3-15 9 7 6-15 2 23zm-73-48 2-14 7 8 7-12-3 18zM1542 711l-2-13 7 7 8-10-3 16z" />
      </g>
    </svg>
  )
}

export const Stadium = memo(function Stadium() {
  return (
    <div className="stadium" aria-hidden="true">
      <svg className="sky" viewBox="0 0 1600 900" preserveAspectRatio="none">
        <defs>
          <path id="stadium-star" d="M0-11Q1-1 9 0Q1 1 0 11Q-1 1-9 0Q-1-1 0-11" />
        </defs>
        <g fill="#fff3ca">
          <use href="#stadium-star" x="644" y="158" />
          <use href="#stadium-star" x="951" y="75" />
          <use href="#stadium-star" x="1343" y="146" />
          <use href="#stadium-star" x="1123" y="210" />
          <use href="#stadium-star" x="74" y="101" />
        </g>
        <path
          d="M680 76h1m230 131h1m-40-91h1m165 42h1m120-87h1m214 23h1m-52 100h1m-557 73h1m-83 62h1m762-281h1M46 300h1m442-242h1m137 62h1m607 15h1"
          stroke="#d6f7fd"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M532 380Q549 342 604 348Q636 289 704 325Q764 314 780 380ZM1264 319Q1294 262 1355 276Q1415 232 1490 268Q1543 138 1630 207V319Z"
          fill="#7cd4df"
          opacity=".4"
        />
      </svg>
      <Floodlights side="left" />
      <Floodlights side="right" />
      <Grandstand />
    </div>
  )
})
