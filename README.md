# One Wicket

**Six balls. One wicket.** Play hand cricket in your browser against a friend, another guest, or a bot. Each ball, both players pick a number from 1 to 6. The batter scores their number unless the bowler matches it and takes the wicket.

[How to play](#how-to-play) · [Run locally](#local-development) · [Configure hosting](#environment-variables) · [Project structure](#project-structure) · [Contribution guidelines](#contribution-guidelines)

![One Wicket lobby with three numbered cricket balls, a floodlit stadium and the three playable match modes](docs/review/series/desktop-lobby.jpg)

[Mobile view](docs/review/series/phone-lobby.jpg) · [Four to win](apps/web/public/tutorial/landscape.mp4) · [Two-player reconnect](docs/review/series/duel.mp4) · [Before and after](docs/review/README.md)

## How to play

### Choose a match

| Mode | Get started |
| --- | --- |
| **Practice with Bot** | Pick Chotu (Easy), Sunny (Medium), or Blaze (Hard). Play at your own pace. |
| **Play a Friend** | Select **Create room** and share the link or eight-character code. Your friend opens the link or enters the code, reviews the schedule and selects **Accept & play**. Invitations last 15 minutes. |
| **Casual Match** | Join the queue for another guest with the same format. You can switch to bot practice or explicitly choose Quick play after eight seconds. A missed connection before the toss puts the waiting guest back in the queue. |

Open **Guest profile** to choose a nickname and [mascot](docs/screenshots/mascot-picker.png).

### Choose the format

**Quick play** starts a single match with one over each. Open **Match setup** beside a starting action for 1–20 overs per innings and a single match or a series of 3, 5 or 7. Each over has six balls. A score of 1.1 overs means seven balls. Select the over count on the pitch to review earlier overs in a longer game.

- **Best of** stops as soon as either player wins a majority. **Play all matches** uses the full schedule, even if the winner is already certain.
- In practice or a friend room, open **Customize each match** to set different overs. Try 1, 2 and 5 in a best of three. The decider is played only at 1–1. **Apply to all** copies the first match’s overs. **Reset** restores Quick play.
- The host locks the schedule when creating the room. Between matches both players choose **Next match**. **Play series again** starts a new series with the same settings and no wins. **Change format** creates a new invitation or queue request online.

### Play a round

1. **Call the toss.** One player calls **Odd** or **Even**. Both pick a number. If the sum matches the call, the caller wins. Otherwise, the other player wins. The winner chooses **Bat first** or **Bowl first**.
2. **Pick in secret.** Tap or click a ball, or press **1–6**. Hover or focus to preview a number. Once you select it, your pick locks until both players have chosen.
3. **Score or take a wicket.** If the numbers differ, the batter scores their own number. If they match, the batter scores zero on that ball and the innings ends. Each side gets the same ball allowance and one wicket.
4. **Switch roles and chase.** The second batter wins as soon as they beat the first score. If they finish below it, the first batter wins.
5. **Break a tie.** Each player gets one ball. The player who just chased bats first. Repeat until one player scores more.

### Scoring example

You bat and pick **6** while the bowler picks **4**. You score six runs. On the next ball, you both pick **3**. You’re out for six, so your opponent needs **7** to win.

To try a delivery, open **How to play** in the lobby. In the [batting example](docs/review/series/phone-tutorial.jpg), the bowler has picked **3**. Pick **3** to see a wicket or any other number to score.

**Four to win** is a 46-second tutorial. Press the gold play button for the [landscape](apps/web/public/tutorial/landscape.mp4) or [portrait](apps/web/public/tutorial/portrait.mp4) cut. The first play chooses the orientation and codec. Rotating keeps the current film and position. Use the player controls to pause, seek and enter fullscreen. English [captions](apps/web/public/tutorial/en.vtt) and a [transcript](apps/web/public/tutorial/transcript.txt) are available inside the dialog.

**Try the last ball** puts you on 10 chasing 14. Mira commits her pick before your turn. A different 4, 5 or 6 wins, a different 3 ties, and a match is out. The challenge ends there, even on a tie. Retry for a fresh delivery or choose **Full practice**. Challenge results never enter the practice record.

<details>
<summary>Match timers, reconnecting, rematches and preferences</summary>

- **Multiplayer** gives you 10 seconds to call the toss or choose a role and 12 seconds to pick a number. A missed turn triggers an automatic choice. Three consecutive misses forfeit the match or unfinished series.
- **Reconnect** by reopening the room link in the same browser profile. You have up to 20 seconds per interruption and 40 seconds total per match. A locked pick stays locked. Both guests must agree to a rematch. Leaving or running out of grace during a series concedes it. Completed scorecards stay on the result screen.
- **Practice** lets you skip the innings break with **Continue**. Press **Escape** or select **Exit** to pause for confirmation. **Play again** starts a fresh toss. You can opt in to tracking wins and losses per bot on this device.
- **Sound** toggles effects in the lobby and matches. The browser remembers this setting. The game respects your device’s reduced motion preference.

</details>

## Local development

Use **Node.js 24** and **pnpm 10.15.1**. Run both commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [One Wicket on localhost](http://localhost:5173/). Vite serves the web app and forwards HTTP and WebSocket requests under `/api` to the local Cloudflare Worker on port 8787. For practice alone, run `pnpm dev:web`.

**To play both sides locally**, open one normal window and one private window. Two ordinary tabs share the same guest session. Create a friend room in one window and join it from the other. See [local multiplayer setup](docs/local-development.md) for a two-device walkthrough and troubleshooting.

### Environment variables

Run `pnpm dev` with the checked-in [development defaults](apps/web/.env.development). A fresh clone needs no cloud account or credentials. For a separate frontend and Worker, configure the two hosts independently.

| Setting | Where to set it | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | Vercel project or [web production file](apps/web/.env.production.example) | Public Worker origin, such as `https://your-worker.your-subdomain.workers.dev`. Leave blank for same-origin hosting. |
| `ALLOWED_ORIGINS` | Cloudflare Worker or [local Wrangler file](apps/worker/.dev.vars.example) | Comma-separated frontend origins permitted to make requests and open sockets. Defaults to same-origin only. |

WebSockets use the API hostname automatically. Room invitations stay on the frontend domain. See [Vercel and Cloudflare setup](docs/cloudflare-setup.md#vercel-frontend) for the optional socket override, preview domains and verification. Never put secrets in `VITE_*` variables.

## Project structure

One Wicket is a TypeScript project organized as a [pnpm workspace](pnpm-workspace.yaml).

| Path | What lives here |
| --- | --- |
| [`apps/web/`](apps/web/) | React and Vite client, including the [lobby](apps/web/src/features/lobby/), [practice matches](apps/web/src/features/practice/), [multiplayer client](apps/web/src/features/multiplayer/), and [3D scenes](apps/web/src/scenes/). |
| [`apps/worker/`](apps/worker/) | Hono API, guest sessions, matchmaking, WebSocket rooms, and [Worker tests](apps/worker/test/). |
| [`packages/game-engine/`](packages/game-engine/) | Rules for the toss, scoring, wickets, chases, and sudden death. Practice and multiplayer use the same engine. |
| [`packages/shared/`](packages/shared/) | Zod schemas and TypeScript types for messages exchanged by the client and Worker. |
| [`tests/`](tests/) | Playwright browser tests and scripts that capture lobby and gameplay screenshots. |
| [`tools/`](tools/) | Scripts for rendering artwork and recording practice and multiplayer matches. |
| [`docs/`](docs/) | Setup guides, architecture diagrams, protocol details, screenshots, and recordings. |

### Architecture and art direction

The [game engine](packages/game-engine/src/index.ts) takes a match state and a player action and returns the next state. In practice, the [bot controller](apps/web/src/features/practice/session.ts) commits its choice before you pick. In multiplayer, the [Matchmaker](apps/worker/src/Matchmaker.ts) pairs guests and a [GameRoom](apps/worker/src/GameRoom.ts) applies the rules. Each player receives their own view over WebSockets, keeping the opponent’s pick hidden until the reveal.

[Room lifecycle and diagrams](docs/multiplayer-architecture.md) · [WebSocket protocol](docs/multiplayer-protocol.md) · [Known limits](docs/multiplayer-architecture.md#limits)

<details>
<summary>Bot strategies, rendering and artwork</summary>

- The [bots](apps/web/src/features/practice/bot.ts) use completed deliveries and the score. Chotu picks randomly. Sunny looks for repeated choices. Blaze also considers sequences, balls remaining, and the scoring rate needed to win.
- The [match controller](apps/web/src/features/practice/useMatch.ts) handles timing, keyboard input, sound, and pauses. [Ball flight](apps/web/src/features/practice/Flight.tsx) uses the [same trajectories](apps/web/src/features/practice/flightPath.ts) for WebGL and the SVG fallback.
- [CricketBall](apps/web/src/scenes/CricketBall.tsx) shares geometry across the three lobby balls. The [shader](apps/web/src/scenes/ball.frag) draws outlines, shading, and numbers. The [shared vector paths](apps/web/src/scenes/design.ts) give each cherry-red ball the same cream digit in WebGL, the SVG fallback and the film. The backs hide the digits before the reveal.
- The [lobby scene](apps/web/src/scenes/Hero.tsx) loads a single React Three Fiber canvas, pauses behind dialogs, and falls back to local stills when WebGL is unavailable. Drag a ball to tilt it. Click it or press **Enter** or **Space** on a focused ball to make it bounce.
- The [illustration guide](docs/illustrations.md) covers the stadium, mascots, and equipment. The [review gallery](docs/review/README.md) compares lobby, pitch and result views.

</details>

## Contribution guidelines

1. **Start with a focused change.** For a bug, describe what happened, what you expected, and how to reproduce it. Include the browser and screen size for layout issues.
2. **Create a branch** from the latest default branch of your fork or checkout. For example, run `git switch -c fix/mobile-scoreboard`.
3. **Work in the relevant package.** Keep rules in the game engine and shared message formats in `packages/shared`. Update the [protocol guide](docs/multiplayer-protocol.md) when messages change. Follow the existing [Prettier configuration](.prettierrc.json).
4. **Verify the change.** Add or update tests for changed behavior. Run the [checks below](#testing-and-screenshots). For UI changes, try a phone and desktop viewport. For multiplayer changes, check both players’ views in separate sessions.
5. **Open a pull request.** Explain the problem, the change, and how you tested it. Link any related issue and include before-and-after screenshots for visual changes. Keep credentials, cookies, and local Wrangler state out of commits.

## Testing and screenshots

Install Chromium once for Playwright. Run these commands from the workspace root.

```sh
pnpm exec playwright install chromium
pnpm lint
pnpm test
pnpm test:e2e
pnpm build
```

- `pnpm lint` checks formatting with Prettier. The build and browser suite also run strict TypeScript checks.
- `pnpm test` runs the engine, bot, rendering, and Worker suites with Vitest. Use `pnpm test:worker` for the Worker suite alone.
- `pnpm test:e2e` starts or reuses the local servers and runs Playwright in Chromium. Tests cover keyboard and touch controls, responsive layouts, rendering fallbacks, and two-player matches. Browser tests use emulated viewports.
- `pnpm build` type-checks and bundles the client and Worker. Run `pnpm preview` to inspect the optimized web app at [localhost on port 4173](http://localhost:4173/). Use `pnpm dev` for local multiplayer. For an optimized local frontend without production overrides, run `pnpm build:local` followed by `DEV_WORKER_URL=http://127.0.0.1:8787 pnpm preview` with the local Worker running.

<details>
<summary>Earlier screenshots and capture commands</summary>

These images document the original artwork. See [current review](docs/review/README.md) for the red balls and final multiplayer build.

**Lobby** · [320 × 568](docs/screenshots/one-wicket-320x568.png) · [375 × 812](docs/screenshots/one-wicket-375x812.png) · [390 × 844](docs/screenshots/one-wicket-390x844.png) · [430 × 932](docs/screenshots/one-wicket-430x932.png) · [768 × 1024](docs/screenshots/one-wicket-768x1024.png) · [844 × 390 landscape](docs/screenshots/one-wicket-844x390.png) · [1280 × 720](docs/screenshots/one-wicket-1280x720.png) · [1440 × 900](docs/screenshots/one-wicket-1440x900.png) · [1920 × 1080](docs/screenshots/one-wicket-1920x1080.png)

**Practice** · [All 28 screenshots](docs/gameplay/README.md) · [Full match with sound](docs/gameplay/practice.mp4) · [Ball reveal](docs/gameplay/desktop/07-reveal.png)

**Multiplayer** · [Two-player walkthrough](docs/multiplayer/README.md) · [Shot preview](docs/screenshots/shot-preview.png) · [Locked pick](docs/screenshots/locked-pick.png) · [Current score](docs/screenshots/current-ball.png)

Run the capture commands with the corresponding server active. The development server supports repeatable practice matches at [`?practiceSeed=1`](http://localhost:5173/?practiceSeed=1). Production ignores this parameter.

```sh
# With pnpm dev running
pnpm screenshots
pnpm screenshots --still --scratch --dialogs 390x844 1440x900
node tests/gameplay.mjs --save

# Recordings require FFmpeg and ffprobe
node tools/record-practice.mjs
node tools/capture-online.mjs

# With pnpm preview running
LOBBY_URL=http://localhost:4173 pnpm test:e2e tests/lobby.spec.ts
pnpm screenshots --build
```

</details>

### Regenerating artwork and the tutorial

Run `node tools/stills.mjs` after changing the [ball designs](apps/web/src/scenes/design.ts). You can inspect a single ball in development at [the material preview](http://localhost:5173/material-proof?ball=6).

Run **`pnpm tutorial`** from the repository root with Node 24, the workspace dependencies, Playwright Chromium, FFmpeg and ffprobe installed. The [film script](tools/tutorial/fixture.ts) runs through the shared engine. The [preflight tests](packages/game-engine/src/tutorial.test.ts) check every reveal, score and challenge result. The renderer uses local game art, trajectories and sound effects with fixed frame times. It generates two MP4s, two WebM alternatives and the posters in [public/tutorial](apps/web/public/tutorial/). The captions and transcript live beside the videos. The render entry and full match fixture stay out of the application bundle.

## Cloudflare and deployment status

[Wrangler configuration](apps/worker/wrangler.jsonc) defines two SQLite-backed Durable Object classes, `Matchmaker` and `GameRoom`. Wrangler applies the `v1` migration locally. There is no separate D1 migration step.

The [project Worker](https://one-wicket.abhiifour.workers.dev/api/health) serves API routes under `/api`. Forks use their own backend by default. See [Cloudflare setup](docs/cloudflare-setup.md) to deploy a Worker and connect a frontend.
