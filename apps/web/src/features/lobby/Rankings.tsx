import { ArrowRight, ChevronLeft, ChevronRight, Globe2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { previewRanks } from './fixtures'
import type { OpenPanel } from './modes'

export function RankItems() {
  return previewRanks.map(({ name, flag, country, rating }, index) => (
    <li key={name} className="rank-item">
      <span className="place">{index + 1}</span>
      <img src={flag} width="24" height="18" alt={country} title={country} />
      <span>{name}</span>
      <b>{rating.toLocaleString('en-US')}</b>
    </li>
  ))
}

export function Rankings({ open }: { open: OpenPanel }) {
  const list = useRef<HTMLOListElement>(null)
  const [end, setEnd] = useState(false)
  function scroll() {
    const rail = list.current!
    if (end) rail.scrollTo({ left: 0 })
    else rail.scrollBy({ left: rail.firstElementChild!.getBoundingClientRect().width })
  }
  const viewAll = (
    <button className="view-all" onClick={() => open('rankings')}>
      View all <ArrowRight size={15} />
    </button>
  )
  return (
    <section className="standings" aria-label="World Rankings preview">
      <div className="rank-title">
        <h2>
          <Globe2 size={21} /> World Rankings
        </h2>
        <div className="rank-links">
          {viewAll}
          <span>Preview</span>
        </div>
      </div>
      <ol
        ref={list}
        className="rail"
        tabIndex={0}
        aria-label="Sample player rankings"
        onScroll={(e) => {
          const el = e.currentTarget
          setEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2)
        }}
      >
        <RankItems />
      </ol>
      <button
        className="next"
        aria-label={end ? 'Back to first player' : 'More players'}
        onClick={scroll}
      >
        {end ? <ChevronLeft size={19} /> : <ChevronRight size={19} />}
      </button>
    </section>
  )
}
