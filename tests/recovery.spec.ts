import { test, expect, type Browser } from '@playwright/test'
import type { Snapshot } from '../packages/shared/src'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const local = process.env.LOBBY_URL || 'http://localhost:5173'
if (!['localhost', '127.0.0.1'].includes(new URL(local).hostname)) throw Error('Use a local server')
const buttonName = (name: string) => ({ name, exact: true })
type Frame = { type: string; state?: Snapshot; error?: string; ack?: string }
type Guest = Awaited<ReturnType<typeof guest>>
type Pair = [Guest, Guest]
type Turn = [number, number]
type Probe = Window & { roomSocket?: WebSocket; lastPick?: string; releaseRematch?: () => void }
async function guest(browser: Browser, mobile: boolean, recording?: string) {
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 844 }
  const context = await browser.newContext({
    baseURL: local,
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: recording ? 'no-preference' : 'reduce',
    recordVideo: recording ? { dir: recording, size: viewport } : undefined,
  })
  // Preserve real browser credentials, transport and server. Retain the last move
  // locally to exercise a duplicate frame and a late packet after a rematch.
  await context.addInitScript((fallback) => {
    if (fallback) Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 })
    const send = WebSocket.prototype.send
    WebSocket.prototype.send = function (data) {
      if (this.url.includes('/api/ws/') && typeof data === 'string') {
        const probe = window as Probe
        probe.roomSocket = this
        if (JSON.parse(data).type === 'SELECT_NUMBER') probe.lastPick = data
      }
      return send.call(this, data)
    }
  }, !!recording)
  const page = await context.newPage()
  const frames: Frame[] = []
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('websocket', (socket) => {
    if (!socket.url().includes('/api/ws/')) return
    socket.on('framereceived', ({ payload }) => {
      const raw = payload.toString()
      if (/"[^"]*(?:token|sessions|cookie|secret|actions|reconnectKey)[^"]*":/i.test(raw))
        errors.push('private field')
      const f = JSON.parse(raw) as Frame
      const s = f.state
      if (s && ['PICK', 'LOCKED'].includes(s.game.phase)) {
        if (s.game.picks[1 - s.seat] !== null) errors.push('opponent pick leaked')
        if ((s.game.picks[s.seat] !== null) !== s.locked[s.seat])
          errors.push('own lock inconsistent')
      }
      frames.push(f)
    })
  })
  const button = (name: string) => page.getByRole('button', buttonName(name))
  const click = (name: string) => button(name)[mobile ? 'tap' : 'click']()
  const phase = (p: string) =>
    // A normal run is held for 820ms. Observe it every frame instead of
    // backing off to assertion intervals longer than the whole phase.
    page.waitForFunction(
      (value) => document.querySelector('.game')?.getAttribute('data-phase') === value,
      p,
      { timeout: 11000 },
    )
  const state = () => frames.filter((f) => f.state).at(-1)?.state!
  return { context, page, frames, state, errors, click, button, phase, markerAt: 0 }
}

async function ready([a, b]: Pair, joined = false) {
  await a.page.goto('/')
  await a.click('Play a Friend')
  await a.click('Create room')
  await expect(a.page.locator('.invite-code')).toBeVisible()
  const url = a.page.url()
  expect(new URL(url).pathname).toMatch(/^\/room\/[A-HJ-NP-Z2-9]{8}$/)
  expect(new URL(url).search + new URL(url).hash).toBe('')
  await b.page.goto(url) // first visit, no prior guest cookie
  await expect(b.page.getByLabel('Room code')).toHaveValue(url.split('/').at(-1)!)
  if (joined) {
    await b.page.locator('button.identity').click()
    await b.page.getByLabel('Display name').fill('MaximumNames14')
    await b.click('Save profile')
    await expect(b.page.locator('button.identity')).toHaveText('MaximumNames14')
    await expect(b.page).toHaveURL(url)
  }
  await expect(b.page.getByTestId('schedule')).toContainText('Quick play')
  await b.click('Accept & play')
  await phase([a, b], 'CALL')
  expect(a.state().players[0].id).not.toBe(b.state().players[1]?.id)
  expect([a.state().seat, b.state().seat]).toEqual([0, 1])
}
const phase = (pair: Pair, value: string) => Promise.all(pair.map((g) => g.phase(value)))
async function pick(pair: Pair, [x, y]: Turn) {
  await phase(pair, 'PICK')
  await Promise.all([pair[0].click('Pick ' + x), pair[1].click('Pick ' + y)])
}
async function start(pair: Pair) {
  await pair[0].click('Even')
  await pick(pair, [4, 2])
  await phase(pair, 'ROLE')
  await pair[0].click('Bat first')
}
async function finish(pair: Pair, winner: number) {
  await phase(pair, 'COMPLETE')
  const [a, b] = pair
  expect(a.state().game.winner).toBe(winner)
  expect(a.state().game).toEqual(b.state().game)
  const reveals = (g: Guest) =>
    g.frames
      .filter(
        (f) =>
          f.state?.matchId === a.state().matchId &&
          ['REVEAL_MOVES', 'DELIVERY_RESULT'].includes(f.type),
      )
      .map(({ state: s }) => [s!.deliveryId, s!.game])
  expect(reveals(a)).toEqual(reveals(b))
  expect(reveals(a)).toHaveLength(1 + 2 * a.state().game.innings.flatMap((i) => i.history).length)
  for (const g of pair) {
    expect(g.frames.every((f) => !f.state || f.state.code === a.state().code)).toBeTruthy()
    expect(g.errors).toEqual([])
  }
}
async function cleanup(...guests: Guest[]) {
  await Promise.all(guests.map((g) => g.context.close()))
}
test('two simultaneous rooms keep four guests, picks and opposite winners separate', async ({
  browser,
}) => {
  test.setTimeout(65000)
  const [a, b, c, d] = await Promise.all(
    [false, true, true, true].map((mobile) => guest(browser, mobile)),
  )
  try {
    const rooms: Pair[] = [
      [a, b],
      [c, d],
    ]
    await Promise.all(rooms.map((r) => ready(r)))
    expect(a.state().code).not.toBe(c.state().code)
    await Promise.all(rooms.map(start))
    await Promise.all([pick(rooms[0], [6, 1]), pick(rooms[1], [2, 2])])
    await Promise.all([a.phase('RESULT'), c.phase('BREAK')])
    await Promise.all([pick(rooms[0], [5, 5]), pick(rooms[1], [4, 1])])
    await a.phase('BREAK')
    await pick(rooms[0], [3, 3])
    await Promise.all([finish(rooms[0], 0), finish(rooms[1], 1)])
    expect(a.state().game.innings.map((i) => i.score)).toEqual([6, 0])
    expect(c.state().game.innings.map((i) => i.score)).toEqual([0, 1])
    await Promise.all([a, b, c, d].map((g) => g.click('Return to lobby')))
  } finally {
    await cleanup(a, b, c, d)
  }
})

test('isolated invite, third guest, interrupted locks, duplicate, hidden tab and simultaneous rematch', async ({
  browser,
}) => {
  test.setTimeout(80000)
  const dir = process.env.RECORD_DUEL ? mkdtempSync(join(tmpdir(), 'ow-duel-')) : undefined
  const pair: Pair = await Promise.all([guest(browser, false, dir), guest(browser, true, dir)])
  const [a, b] = pair
  const third = await guest(browser, true)
  let from = 0,
    to = 0
  try {
    await ready(pair, true)
    await third.page.goto(a.page.url())
    await expect(third.button('Accept & play')).toHaveCount(0)
    await expect(third.page.getByRole('heading')).toHaveText('Room is full.')
    const extra = await third.context.newPage()
    await extra.goto(a.page.url())
    await expect(extra.getByRole('button', buttonName('Accept & play'))).toHaveCount(0)
    await expect(extra.getByRole('heading')).toHaveText('Room is full.')
    await start(pair)
    await pick(pair, [3, 2])
    await phase(pair, 'REVEAL')
    await expect(a.page.locator('.runs strong')).toHaveText('0')
    await phase(pair, 'RESULT')
    await b.context.setOffline(true)
    await expect(a.page.locator('.reconnect')).toBeVisible()
    await b.context.setOffline(false)
    await expect(a.page.locator('.reconnect')).toHaveCount(0, { timeout: 9500 })
    await pick(pair, [2, 2])
    await phase(pair, 'BREAK')
    const cdp = await b.context.newCDPSession(b.page)
    await cdp.send('Page.setWebLifecycleState', { state: 'frozen' })
    await a.phase('PICK')
    await cdp.send('Page.setWebLifecycleState', { state: 'active' })
    await b.phase('PICK')

    await b.click('Pick 4')
    await b.phase('LOCKED')
    const resend = () =>
      b.page.evaluate(() => {
        const p = window as Probe
        p.roomSocket!.send(p.lastPick!)
        return JSON.parse(p.lastPick!).actionId as string
      })
    const id = await resend()
    await expect.poll(() => b.frames.filter((f) => f.ack === id).length).toBe(2)
    await a.page.reload()
    await a.phase('PICK')
    await expect.poll(() => a.state().locked).toEqual([false, true])
    expect(a.state().game.picks).toEqual([null, null])
    from = Date.now()
    await b.context.setOffline(true)
    await expect(a.page.locator('.reconnect')).toContainText('disconnected')
    await expect(b.page.locator('.reconnect')).toContainText(/within (1\d|20)s/)
    if (dir) await a.page.waitForTimeout(1450) // let the countdown read in the recording
    await b.context.setOffline(false)
    await expect(a.page.locator('.reconnect')).toHaveCount(0, { timeout: 9500 })
    await expect(b.page.locator('.locked-text')).toContainText('You picked 4')
    expect(b.state().game.picks).toEqual([null, 4])
    await a.click('Pick 6')
    await phase(pair, 'REVEAL')
    await finish(pair, 1)
    expect(a.state().game.innings.map((i) => i.score)).toEqual([3, 4])
    await expect(b.page.locator('.result-sheet')).toContainText('You won by 1 wicket.')
    if (dir) await a.page.waitForTimeout(1900) // hold final scorecards on screen
    to = Date.now()
    if (dir) {
      // Calibration outside the clip. Map a distinct frame in each recording
      // to wall time without aligning on a reveal or altering gameplay speed.
      await a.page.waitForTimeout(250)
      await Promise.all(
        pair.map(async (g) => {
          g.markerAt = await g.page.evaluate(async () => {
            const marker = document.createElement('div')
            marker.style.cssText =
              'position:fixed;inset:0 auto auto 0;z-index:2147483647;width:48px;height:48px;background:#ff00ff'
            await new Promise(requestAnimationFrame)
            document.body.append(marker)
            const at = Date.now()
            await new Promise((resolve) => setTimeout(resolve, 320))
            marker.remove()
            return at
          })
        }),
      )
    }
    const old = a.state().matchId
    // Hold each outbound request until both people have actually pressed
    // Rematch. Otherwise the faster browser can replace the slower one's
    // button with Accept before the second input lands.
    for (const g of pair) {
      const markers = await g.page
        .locator('.line-score .over')
        .evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().left))
      expect(markers).toHaveLength(2)
      expect(Math.abs(markers[0] - markers[1])).toBeLessThan(1)
      await g.page.evaluate(() => {
        const probe = window as Probe
        const socket = probe.roomSocket!
        const send = socket.send.bind(socket)
        socket.send = (data) => {
          if (typeof data === 'string' && JSON.parse(data).type === 'REQUEST_REMATCH') {
            socket.send = send
            probe.releaseRematch = () => send(data)
          } else send(data)
        }
      })
    }
    await Promise.all(pair.map((g) => g.click('Rematch')))
    await Promise.all(pair.map((g) => g.page.evaluate(() => (window as Probe).releaseRematch!())))
    await phase(pair, 'CALL')
    expect(a.state().matchId).not.toBe(old)
    expect(b.state().matchId).toBe(a.state().matchId)
    const errors = b.frames.filter((f) => f.error === 'STALE').length
    await resend()
    await expect.poll(() => b.frames.filter((f) => f.error === 'STALE').length).toBe(errors + 1)
    expect(a.state().game.innings).toEqual([])
    await Promise.all(pair.map((g) => g.click('Exit match')))
    await Promise.all(pair.map((g) => g.click('Leave match')))
    for (const g of pair) {
      await expect(g.button('Practice with Bot')).toBeVisible()
      await expect
        .poll(async () => (await (await g.context.request.post('/api/guest')).json()).active)
        .toBeNull()
      expect(g.errors).toEqual([])
    }
  } finally {
    await cleanup(...pair, third)
  }
  if (dir) {
    const tracks = await Promise.all(
      pair.map(async (g) => ({ file: await g.page.video()!.path(), markerAt: g.markerAt })),
    )
    const manifest = join(dir, 'timestamps.json')
    writeFileSync(manifest, JSON.stringify({ tracks, from, to }))
    execFileSync('node', ['tools/duel.mjs', manifest])
  }
})

test('grace expiry awards a forfeit and a returning guest sees the same result', async ({
  browser,
}) => {
  test.setTimeout(50000)
  const pair: Pair = await Promise.all([guest(browser, true), guest(browser, true)])
  const [a, b] = pair
  try {
    await ready(pair)
    await a.click('Even')
    await phase(pair, 'PICK')
    await b.context.setOffline(true)
    await expect(a.page.locator('.reconnect')).toContainText('disconnected')
    await expect(a.page.locator('.result-sheet')).toContainText('forfeit', { timeout: 26000 })
    await b.context.setOffline(false)
    await b.phase('COMPLETE')
    expect(a.state().forfeit).toBe('disconnect')
    expect(b.state().game).toEqual(a.state().game)
    expect(a.state().game.winner).toBe(0)
    await Promise.all(pair.map((g) => g.click('Return to lobby')))
  } finally {
    await cleanup(...pair)
  }
})

test('cancel, drop a casual assignment, automatically requeue the other guest, match once', async ({
  browser,
}) => {
  test.setTimeout(52000)
  const [a, b, c] = await Promise.all([
    guest(browser, true),
    guest(browser, false),
    guest(browser, true),
  ])
  try {
    // Lose the second browser after MATCH_FOUND but before the assigned room upgrade.
    await b.context.routeWebSocket(/\/api\/ws\/[A-Z2-9]{8}$/, () => {})
    await Promise.all([a, b, c].map((g) => g.page.goto('/')))
    await a.click('Casual Match')
    await expect(a.page.locator('.waiting-time')).toBeVisible()
    await a.click('Cancel')
    await a.click('Casual Match')
    await expect(a.page.locator('.waiting-time')).toBeVisible()
    await b.click('Casual Match')
    await expect.poll(() => a.state()?.status).toBe('WAITING')
    const dropped = a.state().code
    await b.context.close()
    await expect(a.page.locator('.waiting-time')).toBeVisible({ timeout: 27000 })
    await c.click('Casual Match')
    await phase([a, c], 'CALL')
    expect(a.state().code).not.toBe(dropped)
    expect(a.state().players).toEqual(c.state().players)
    expect(a.state().players[0].id).not.toBe(a.state().players[1]!.id)
    expect(a.frames.filter((f) => f.type === 'MATCH_FOUND')).toHaveLength(2)
    expect(c.frames.filter((f) => f.type === 'MATCH_FOUND')).toHaveLength(1)
    await a.click('Exit match')
    await a.click('Leave match')
    await c.click('Return to lobby')
    await c.click('Casual Match')
    await c.click('Practice with Bot')
    await c.click('Easy')
    await c.phase('CALL')
    await expect(c.page.locator('.game')).toHaveAttribute('data-mode', 'PRACTICE')
  } finally {
    await cleanup(a, b, c)
  }
})

test('a lost outbound touch is retried once with the same action ID after reconnect', async ({
  browser,
}) => {
  const pair: Pair = await Promise.all([guest(browser, true), guest(browser, false)])
  const [a, b] = pair
  try {
    await ready(pair)
    await a.click('Even')
    await phase(pair, 'PICK')
    // Deliberately lose only the first outgoing choice. Subsequent sync, retry,
    // and acknowledgement all use the real WebSocket and authenticated Worker.
    await a.page.evaluate(() => {
      const p = window as Probe
      const socket = p.roomSocket!
      const send = socket.send.bind(socket)
      socket.send = (data) => {
        if (typeof data === 'string' && JSON.parse(data).type === 'SELECT_NUMBER') {
          p.lastPick = data
          socket.send = send
          return
        }
        send(data)
      }
    })
    const box = (await a.button('Pick 4').boundingBox())!
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    await a.page.touchscreen.tap(x, y)
    await a.page.touchscreen.tap(x + 2, y - 2)
    await a.page.keyboard.press('6')
    await expect(a.page.locator('.instruction')).toContainText('Sending your pick')
    await expect(a.button('Pick 2')).toBeDisabled()
    const id = await a.page.evaluate(() => JSON.parse((window as Probe).lastPick!).actionId)
    await a.context.setOffline(true)
    await expect(b.page.locator('.reconnect')).toBeVisible()
    await a.context.setOffline(false)
    await a.phase('LOCKED')
    await expect(a.page.locator('.locked-text')).toContainText('You picked 4')
    expect(a.frames.filter((f) => f.ack === id)).toHaveLength(1)
    await expect.poll(() => b.state().locked).toEqual([true, false])
    expect(b.state().game.picks).toEqual([null, null])
    await b.click('Pick 2')
    await phase(pair, 'REVEAL')
    expect(a.state().game.picks).toEqual([4, 2])
    await phase(pair, 'ROLE')
    await a.click('Exit match')
    await a.click('Leave match')
    await b.click('Return to lobby')
    expect(a.errors.concat(b.errors)).toEqual([])
  } finally {
    await cleanup(...pair)
  }
})

test('custom series ends 2–1 after a refresh, two ready votes and a replay', async ({
  browser,
}) => {
  test.setTimeout(120000)
  const pair: Pair = await Promise.all([guest(browser, false), guest(browser, true)])
  const [a, b] = pair
  const format = { matches: 3, finish: 'bestOf', overs: [1, 2, 5] }
  const snap = async (g: Guest, name: string) => {
    if (process.env.SERIES_DIR)
      await g.page.screenshot({ path: join(process.env.SERIES_DIR, name + '.jpg'), quality: 90 })
  }
  try {
    await a.page.goto('/')
    await a.click('Play a Friend')
    await a.click('Match setup')
    await a.click('3')
    await a.click('Customize each match')
    for (const i of [2, 3])
      await a.page
        .getByLabel('Match ' + i + ' overs', { exact: true })
        .selectOption(String(format.overs[i - 1]))
    await a.click('Apply format')
    await a.click('Create room')
    await expect(a.page.locator('.invite-code')).toBeVisible()
    await b.page.goto(a.page.url())
    await expect(b.button('Accept & play')).toBeVisible()
    for (const g of pair) {
      await expect(g.page.getByTestId('schedule')).toContainText('Best of 3')
      await expect(g.page.getByTestId('schedule').locator('li b')).toHaveText(['1', '2', '5'])
      await expect(g.button('Match setup')).toHaveCount(0)
    }
    expect(a.state().players[1]).toBeNull()
    await b.click('Accept & play')
    const ids = new Set<string>()
    let series = ''
    for (const round of [0, 1, 2]) {
      await phase(pair, 'CALL')
      const r = a.state()
      if (!round) series = r.series.id
      ids.add(r.matchId)
      expect(ids.size).toBe(round + 1)
      expect(r.series).toEqual(b.state().series)
      expect(r.series).toMatchObject({ id: series, format, index: round, matchId: r.matchId })
      expect(r.ready).toEqual([true, true])
      expect(r.game.innings).toEqual([])
      expect(r.game.picks).toEqual([null, null])
      await start(pair)
      await phase(pair, 'PICK')
      expect(a.state().game.innings[0].limit).toBe(6 * format.overs[round])
      if (round === 1) {
        await pick(pair, [2, 2])
        await phase(pair, 'BREAK')
        await pick(pair, [1, 4])
      } else {
        await pick(pair, [6, 1])
        await phase(pair, 'RESULT')
        await pick(pair, [2, 2])
        await phase(pair, 'BREAK')
        await pick(pair, [3, 3])
      }
      await finish(pair, round === 1 ? 1 : 0)
      expect(a.state().ready).toEqual([false, false])
      expect(a.state().series).toEqual(b.state().series)
      expect(a.state().series.cards.map((c) => c.matchId)).toEqual([...ids])
      for (const g of pair)
        await expect(g.page.locator('.series-card tbody')).toHaveCount(round + 1)
      if (round === 0) {
        await a.click('Next match')
        await expect.poll(() => b.state().ready).toEqual([true, false])
        await a.page.reload()
        await a.phase('COMPLETE')
        expect(a.state().ready).toEqual([true, false])
        await expect(a.page.locator('.next-match button')).toBeDisabled()
        await expect(b.page.locator('.reconnect')).toHaveCount(0)
        await b.page.setViewportSize({ width: 667, height: 320 })
        await b.click('Next match')
        await expect(b.page.locator('.starting')).toBeInViewport({ ratio: 1 })
        await expect(b.page.locator('.format-note')).toHaveText('Match 2 of 3 · 2 overs each')
        await snap(b, 'landscape-toss')
        await b.page.setViewportSize({ width: 390, height: 844 })
      } else if (round === 1) {
        await Promise.all(pair.map((g) => g.click('Next match')))
      }
    }
    expect(a.state().series.wins).toEqual([2, 1])
    await expect(a.page.getByTestId('series-tally')).toHaveText('Final score 2–1')
    await expect(b.page.getByTestId('series-tally')).toHaveText('Final score 1–2')
    await snap(a, 'desktop-final')
    await snap(b, 'phone-final')
    await b.page.setViewportSize({ width: 568, height: 320 })
    await a.click('Play series again')
    const decline = b.button('Decline')
    await expect(decline).toBeInViewport({ ratio: 1 })
    expect(
      await decline.evaluate((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return range.getClientRects().length
      }),
    ).toBe(1)
    await snap(b, 'landscape-replay')
    await b.page.getByRole('button', { name: /Accept replay/ }).tap()
    await phase(pair, 'CALL')
    expect(a.state().series).toEqual(b.state().series)
    expect(ids.has(a.state().matchId)).toBe(false)
    expect(a.state().series.id).not.toBe(series)
    expect(a.state().series).toMatchObject({ index: 0, wins: [0, 0], cards: [], format })
    const stale = () => b.frames.filter((f) => f.error === 'STALE').length
    const before = stale()
    await b.page.evaluate(() => {
      const p = window as Probe
      p.roomSocket!.send(p.lastPick!)
    })
    await expect.poll(stale).toBe(before + 1)
    expect(b.state().game.phase).toBe('CALL')
    await b.click('Exit match')
    await b.click('Concede series')
    await a.phase('COMPLETE')
    await expect(a.page.locator('.result-sheet')).toContainText('forfeit')
    expect(a.state().series.cards).toEqual([])
    await a.click('Change format')
    await a.click('Reset')
    await a.click('Apply format')
    await expect(a.page.getByTestId('schedule')).toContainText('Quick play')
    await a.click('Leave room')
    for (const g of pair) expect(g.errors).toEqual([])
  } finally {
    await cleanup(...pair)
  }
})

test('casual separates identical overs by finish rule until an explicit Quick play switch', async ({
  browser,
}) => {
  test.setTimeout(46000)
  const [a, b, c, d] = await Promise.all([true, false, true, false].map((m) => guest(browser, m)))
  try {
    await Promise.all([a, b, c, d].map((g) => g.page.goto('/')))
    await Promise.all(
      [a, b, c].map(async (g) => {
        await g.click('Casual match setup')
        await g.click('3')
        await g.click('2 overs')
        await expect(g.button('Customize each match')).toHaveCount(0)
        if (g !== a) await g.click('Play all matches')
        await g.click('Apply format')
      }),
    )
    for (const g of [a, b]) {
      await g.click('Casual Match')
      await expect(g.page.locator('.waiting-time')).toBeVisible()
    }
    await c.click('Casual Match')
    await phase([b, c], 'CALL')
    expect(b.state().series.format).toEqual({ matches: 3, finish: 'all', overs: [2, 2, 2] })
    expect(b.state().series).toEqual(c.state().series)
    await b.click('Exit match')
    await b.click('Concede series')
    await c.click('Home')
    await expect(a.button('Switch to Quick play')).toBeVisible({ timeout: 11000 })
    expect(a.frames.some((f) => f.type === 'MATCH_FOUND')).toBe(false)
    await a.click('Switch to Quick play')
    await expect(a.page.locator('.format-note')).toContainText('Quick play')
    await d.click('Casual Match')
    await phase([a, d], 'CALL')
    expect(a.state().series.format).toEqual({ matches: 1, finish: 'bestOf', overs: [1] })
    expect(a.state().series).toEqual(d.state().series)
    await a.click('Exit match')
    await a.click('Leave match')
    await d.click('Return to lobby')
    for (const g of [a, b, c, d]) {
      expect(g.errors).toEqual([])
      expect(g.frames.filter((f) => f.type === 'MATCH_FOUND')).toHaveLength(1)
    }
  } finally {
    await cleanup(a, b, c, d)
  }
})
