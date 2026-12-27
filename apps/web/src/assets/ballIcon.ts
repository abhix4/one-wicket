// Keep the buttons, preview, and both sides of the reveal usable if the
// connection drops after the lobby loads. The film reads the same seven SVGs.
const artwork = import.meta.glob<string>('./pick-*.svg', {
  eager: true,
  import: 'default',
  query: '?raw',
})
const icons = Array.from(
  { length: 7 },
  (_, n) => 'data:image/svg+xml,' + encodeURIComponent(artwork['./pick-' + n + '.svg']),
)
export function ballIcon(n: number | null) {
  return icons[n ?? 0]
}
