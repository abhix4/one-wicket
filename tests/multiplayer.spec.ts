type Frame = {
  type: string
  state: {
    game: { picks: (number | null)[] }
    locked: boolean[]
    players: object[]
    matchId: string
  }
}
import { expect, test, type Page, type Browser } from '@playwright/test'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const phase = (page: Page, value: string) =>
  page.waitForFunction(
    (phase) => document.querySelector('.game')?.getAttribute('data-phase') === phase,
    value,
    { timeout: 9000 },
  )
async function player(browser: Browser, mobile: boolean, name: string) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const frames: Frame[] = []
  page.on('pageerror', (err) => console.log(err.stack))
  page.on('websocket', (socket) => {
    if (socket.url().includes('/api/ws/'))
      socket.on('framereceived', (e) => frames.push(JSON.parse(e.payload.toString())))
  })
  await page.goto('/')
  await button(page, 'Guest profile').click()
  await page.getByLabel('Display name').fill(name)
  const avatar = mobile ? 'bat' : 'player'
  await button(page, 'Choose ' + avatar).click()
  await expect(page.locator('.mascot-stage .mascot-figure')).toHaveAttribute(
    'data-character',
    avatar,
  )
  await button(page, 'Save profile').click()
  await expect(button(page, 'Guest profile')).toContainText(name)
  await expect(page.locator('.guest .mascot-figure')).toHaveAttribute('data-character', avatar)
  return { page, frames, context }
}
async function setup(browser: Browser, casual = false) {
  const first = await player(browser, false, 'SilentSix'),
    second = await player(browser, true, 'CoverDrive')
  const a = first.page,
    b = second.page
  if (casual) {
    for (const p of [a, b]) await p.locator('button.casual').click()
  } else {
    await a.locator('button.friend').click()
    await button(a, 'Create room').click()
    await expect(a.locator('.invite-code')).toBeVisible()
    await b.goto(a.url())
    await expect(b.getByTestId('schedule')).toContainText('Quick play')
    await button(b, 'Accept & play').tap()
  }
  await Promise.all([phase(a, 'CALL'), phase(b, 'CALL')])
  expect(a.url()).toEqual(b.url())
  await expect(a.locator('.bot-info')).toContainText('CoverDrive')
  await expect(b.locator('.bot-info')).toContainText('SilentSix')
  await expect(a.locator('.bot-info .mascot-figure')).toHaveAttribute('data-character', 'bat')
  await expect(b.locator('.bot-info .mascot-figure')).toHaveAttribute('data-character', 'player')
  return { a, b, first, second }
}
for (const casual of [false, true]) {
  test(
    (casual ? 'casual' : 'friend') + ' match, simultaneous reveal, refresh and rematch',
    async ({ browser }) => {
      test.setTimeout(65000)
      const { a, b, first, second } = await setup(browser, casual)
      const all = (s: string) => Promise.all([phase(a, s), phase(b, s)])
      const caller = (await button(a, 'Even').count()) ? a : b
      const follower = caller === a ? b : a
      const theirs = caller === a ? second : first
      await button(caller, 'Even').click()
      await all('PICK')
      await expect(caller.getByRole('timer')).toHaveAccessibleName(/Your turn/)
      await caller.keyboard.press('6')
      await phase(caller, 'LOCKED')
      await expect(caller.getByRole('timer')).toHaveAccessibleName(/Opponent’s turn/)
      await expect(caller.locator('.locked-text')).toContainText('You picked 6')
      await expect(follower.locator('.locked-text')).toHaveCount(0)
      await expect.poll(() => theirs.frames.at(-1)!.state?.locked?.[0]).toBe(true)
      const snapshot = theirs.frames.at(-1)!.state
      expect(snapshot.game.picks).toEqual([null, null])
      expect(snapshot.players[0]).not.toHaveProperty('token')
      if (!casual) {
        await caller.reload()
        await phase(caller, 'LOCKED')
        await expect(button(caller, 'Pick 1')).toBeDisabled()
        await follower.reload()
        await phase(follower, 'PICK')
        expect(theirs.frames.at(-1)!.state.game.picks).toEqual([null, null])
      }
      await button(follower, 'Pick 2').click()
      await all('REVEAL')
      await expect(caller.locator('.reveal-text')).toContainText('You picked 6')
      await expect(follower.locator('.reveal-text')).toContainText('You picked 2')
      await all('ROLE')
      await button(caller, 'Bat first').click()
      async function play(x: number, y: number) {
        await all('PICK')
        await Promise.all([
          button(caller, 'Pick ' + x).click(),
          button(follower, 'Pick ' + y).click(),
        ])
        await all('REVEAL')
        const reveal = (frames: Frame[]) =>
          frames.filter((f) => f.type === 'REVEAL_MOVES').at(-1)!.state
        expect(reveal(first.frames).game).toEqual(reveal(second.frames).game)
        await all('RESULT')
      }
      await play(6, 1)
      for (const p of [a, b]) await expect(p.locator('.runs strong')).toHaveText('6')
      await play(3, 3)
      await all('BREAK')
      await play(1, 4)
      await play(5, 5)
      await all('COMPLETE')
      await expect(caller.locator('.result-sheet')).toContainText('You won by 2 runs.')
      await expect(follower.locator('.result-sheet')).toContainText('won by 2 runs.')
      const id = theirs.frames.at(-1)!.state.matchId
      await button(caller, 'Rematch').click()
      await follower.getByRole('button', { name: /Accept rematch/ }).click()
      await all('CALL')
      expect(theirs.frames.at(-1)!.state.matchId).not.toBe(id)
      await button(caller, 'Exit match').click()
      await button(caller, 'Leave match').click()
      await expect(follower.locator('.result-sheet')).toContainText('Your opponent has left')
      await button(follower, 'Return to lobby').click()
      await button(follower, 'Practice with Bot').click()
      await button(follower, 'Medium').click()
      await phase(follower, 'CALL')
      await first.context.close()
      await second.context.close()
    },
  )
}
test('queue cancellation, invalid links and Worker failure keep practice available', async ({
  page,
}) => {
  await page.goto('/')
  await page.locator('button.casual').click()
  await expect(page.locator('.waiting-time')).toBeVisible()
  await button(page, 'Cancel').click()
  await page.locator('button.friend').click()
  await page.getByLabel('Room code').fill('BAD')
  await button(page, 'Join room').click()
  await expect(page.getByRole('alert')).toContainText('eight')
  await button(page, 'Close').click()
  await page.goto('/room/ZZZZZZZZ')
  await expect(page.getByRole('heading')).toHaveText('Room not found.')
  await button(page, 'Return to lobby').click()
  await page.route('**/api/**', (route) => route.abort())
  await page.locator('button.casual').click()
  await expect(button(page, 'Try again')).toBeVisible()
  await button(page, 'Return to lobby').click()
  await button(page, 'Practice with Bot').click()
  await button(page, 'Easy').click()
  await phase(page, 'CALL')
})
test('small screens, reconnect after connection loss and resume a turn', async ({ browser }) => {
  test.setTimeout(40000)
  const { a, b, first, second } = await setup(browser)
  await b.setViewportSize({ width: 320, height: 568 })
  await button(a, 'Even').click()
  await phase(b, 'PICK')
  await button(a, 'Pick 3').click()
  await phase(a, 'LOCKED')
  await second.context.setOffline(true)
  await expect(b.locator('.reconnect')).toBeVisible()
  await expect(a.locator('.reconnect')).toContainText('disconnected')
  await second.context.setOffline(false)
  await expect(b.locator('.reconnect')).toHaveCount(0, { timeout: 8000 })
  await expect(a.locator('.reconnect')).toHaveCount(0)
  await expect(button(a, 'Pick 4')).toBeDisabled()
  for (const selector of ['.match-actions', '.bot-info', '.shot:last-child', '.instruction']) {
    await expect(b.locator(selector)).toBeInViewport({ ratio: 0.99 })
  }
  await button(b, 'Pick 1').tap()
  await phase(b, 'ROLE')
  await first.context.close()
  await second.context.close()
})

test('friend invitation, copy fallback, expiry and correcting a broken link', async ({
  browser,
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined }),
  )
  await page.goto('/room/ZZZZZZZZ')
  await button(page, 'Enter another code').click()
  await expect(page).toHaveURL('/')
  const input = page.getByLabel('Room code')
  await input.fill('abcd- ef23')
  await expect(input).toHaveValue('ABCDEF23')
  await input.fill(new URL('/room/ABCD2345?source=friend', page.url()).href)
  await expect(input).toHaveValue('ABCD2345')
  await input.fill('https://other.example/room/ABCD2345')
  await button(page, 'Join room').click()
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toBeFocused()
  await button(page, 'Create room').click()
  const code = await page.locator('.invite-code strong').innerText()
  const timer = page.locator('.expiry time')
  await expect(timer).toHaveText(/^(15:00|14:\d{2})$/)
  const start = await timer.textContent()
  await expect(timer).not.toHaveText(start!)
  await button(page, 'Copy room code ' + code).click()
  await expect(page.getByRole('textbox')).toHaveValue(code)
  await button(page, 'Copy link').click()
  await expect(page.getByRole('textbox')).toHaveValue(page.url())
  // A failed guest request must preserve both the destination and the
  // opportunity to decline. Viewing the schedule never takes the second seat.
  const newcomer = await browser.newContext({
    viewport: { width: 320, height: 568 },
    isMobile: true,
    hasTouch: true,
  })
  try {
    const guest = await newcomer.newPage()
    await guest.route('**/api/guest', (route) => route.abort('timedout'), { times: 1 })
    await guest.goto(page.url())
    await expect(guest.getByRole('heading')).toContainText('Couldn’t connect')
    await button(guest, 'Try again').tap()
    await expect(guest.getByTestId('schedule')).toContainText('Quick play')
    await expect(guest).toHaveURL(page.url())
    await expect(guest.getByLabel('Room code')).toHaveValue(code)
    await button(guest, 'Leave').tap()
    await expect(button(guest, 'Practice with Bot')).toBeVisible()
    await expect(page.locator('.invite-code strong')).toHaveText(code)
  } finally {
    await newcomer.close()
  }
  await button(page, 'Leave room').click()
})
