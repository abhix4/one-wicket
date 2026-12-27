import ground from '../assets/ground.svg'

export function Stadium() {
  return (
    <div className="stadium" aria-hidden>
      <img className="grandstand" src={ground} alt="" fetchPriority="high" draggable={false} />
    </div>
  )
}
