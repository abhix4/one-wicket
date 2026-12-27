// Three real multiplayer games. Count live resources at identical result boundaries
// and again once both guests return home. No guest state is written to the report.
import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const baseURL = process.env.LOBBY_URL || 'http://localhost:4173'
assert.ok(['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
async function open(mobile) {
  const ctx = await browser.newContext({
    baseURL,
    viewport: mobile ? { width: 360, height: 800 } : { width: 1024, height: 768 },
    hasTouch: mobile,
    isMobile: mobile,
  })
  const p = await ctx.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const cdp = await ctx.newCDPSession(p)
  await p.addInitScript(() => {
    const timers = new Set(),
      sockets = new Set(),
      contexts = [],
      sources = new Set()
    const schedule = window.setTimeout.bind(window),
      cancel = window.clearTimeout.bind(window)
    const repeat = window.setInterval.bind(window),
      clear = window.clearInterval.bind(window)
    window.setTimeout = (fn, ms, ...args) => {
      if (typeof fn !== 'function') return schedule(fn, ms, ...args)
      const n = schedule(() => {
        timers.delete(n)
        fn.apply(window, args)
      }, ms)
      timers.add(n)
      return n
    }
    window.setInterval = (...args) => {
      const n = repeat(...args)
      timers.add(n)
      return n
    }
    window.clearTimeout = (n) => {
      timers.delete(n)
      cancel(n)
    }
    window.clearInterval = (n) => {
      timers.delete(n)
      clear(n)
    }
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args)
        sockets.add(this)
        this.addEventListener('close', () => sockets.delete(this), { once: true })
      }
    }
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      const c = get.call(this, type, ...args)
      if (type.startsWith('webgl') && c && !contexts.some((r) => r.deref() === c))
        contexts.push(new WeakRef(c))
      return c
    }
    for (const name of ['createOscillator', 'createBufferSource']) {
      const create = AudioContext.prototype[name]
      AudioContext.prototype[name] = function (...args) {
        const node = create.call(this, ...args)
        sources.add(node)
        node.addEventListener('ended', () => sources.delete(node), { once: true })
        return node
      }
    }
    window.sample = () => ({
      timers: timers.size,
      sockets: sockets.size,
      canvas: document.querySelectorAll('canvas').length,
      retainedContexts: contexts.filter((r) => r.deref()).length,
      webgl: contexts.filter((r) => r.deref() && !r.deref().isContextLost()).length,
      playing: sources.size,
    })
  })
  const button = (name) => p.getByRole('button', { name, exact: true })
  const act = (name) => button(name)[mobile ? 'tap' : 'click']()
  async function measure() {
    await p.waitForFunction(() => window.sample().playing === 0)
    await cdp.send('HeapProfiler.collectGarbage')
    const { usedSize } = await cdp.send('Runtime.getHeapUsage')
    return { heap: usedSize, ...(await p.evaluate(() => window.sample())) }
  }
  return { ctx, p, act, button, errors, measure }
}
try {
  const pair = await Promise.all([open(false), open(true)])
  const [a, b] = pair
  await a.p.goto('/')
  await a.act('Play a Friend')
  await a.act('Create room')
  await a.p.locator('.invite-code').waitFor()
  await b.p.goto(a.p.url())
  await b.act('Accept & play')
  const report = []
  async function sample(stage) {
    // Include the longest cue tail and renderer disposal before sampling.
    await a.p.waitForTimeout(1600)
    const result = { stage, desktop: await a.measure(), phone: await b.measure() }
    console.log(result)
    report.push(result)
    for (const s of [result.desktop, result.phone]) {
      assert.equal(s.playing, 0)
      assert.equal(s.sockets, stage === 'lobby' ? 0 : 1)
      assert.ok(s.canvas <= 1)
      assert.ok(s.webgl <= 1)
      assert.ok(s.timers <= (stage === 'lobby' ? 0 : 1))
    }
  }
  const pick = (x, y) => Promise.all([a.act('Pick ' + x), b.act('Pick ' + y)])
  for (let i = 0; i < 3; i++) {
    await a.act('Even')
    await pick(4, 2)
    await a.act('Bat first')
    await pick(2, 2)
    await pick(3, 4)
    await Promise.all(pair.map((g) => g.p.locator('.result-sheet').waitFor()))
    assert.match(await b.p.locator('.result-sheet').innerText(), /You won by 1 wicket/)
    await sample('game ' + (i + 1))
    if (i < 2) {
      await b.act('Rematch')
      await a.p.getByRole('button', { name: /Accept rematch/ }).click()
    }
  }
  await Promise.all(pair.map((g) => g.act('Return to lobby')))
  await Promise.all(pair.map((g) => g.button('Practice with Bot').waitFor()))
  await sample('lobby')
  for (const g of pair) {
    assert.deepEqual(g.errors, [])
    await g.ctx.close()
  }
  await writeFile('docs/review/series/rematches.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await browser.close()
}
