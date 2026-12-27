# Earlier single-match review

This is the archived baseline. See [the series build and current results](README.md) for the latest measurements, invitation flow and film.

Start with [the local preview](http://localhost:4173/) if the review servers are still running. To start fresh, run **`pnpm dev`** from the workspace root, then open [the lobby](http://localhost:5173/). Use Node 24 and pnpm 10.15.1. To reproduce the optimized preview, run `pnpm build:local` and then `DEV_WORKER_URL=http://127.0.0.1:8787 pnpm preview` with the local Worker running.

- **Learn** · How to play → Four to win → Try the last ball. Mira commits a number before the buttons appear. Pick 3 for a chance at a tie or 4–6 to try to win. Retry never changes practice stats.
- **Invite** · Play a Friend → Create room. Paste the link into a private window or a different browser profile, then choose Join room. Two ordinary tabs share a seat. A localhost invitation stays on this computer. For another device on trusted Wi-Fi, follow the [LAN steps](../local-development.md#lan) and copy the invite from the LAN address.
- **Play** · Have the host call Even. Choose 4 and 2, then Bat first. Try 3 against 2, then both choose 2. With the guest chasing 4, lock 4 on the guest and refresh. Once reconnected, bowl 6 on the host. Both players should see 4–3. Request and accept a rematch.
- **Watch** · [Both clients through reconnect, reveal and result](duel.mp4) runs 7.16 seconds at 1680×844, 25 fps. A desktop Chromium page and a touch-emulated Chromium page used separate sessions against the local Worker. The recording uses the low-power SVG path with motion enabled. The picks swap sides because each player sees their own ball on the left. This silent QA clip contains no invitation, cookies or session keys.

## Gallery

The existing home layout stayed in place. The first pass replaced the multicolor balls with a shared red print, simplified the pitch and made the six numbered balls the controls. The second pass addressed the weakest moments in a whole game. A locked pick stays private, the chase equation remains visible, flying bails mark the wicket, and a last-ball finish now says why the player won or lost. The first tie-break fits alongside both innings. Later rounds have a labeled, keyboard-scrollable scorecard.

| Moment | Phone before | Phone after | Desktop before | Desktop after |
| --- | --- | --- | --- | --- |
| Lobby | [![Lobby phone before](before/phone-lobby.jpg)](before/phone-lobby.jpg) | [![Lobby phone after](after/phone-lobby.jpg)](after/phone-lobby.jpg) | [![Lobby desktop before](before/desktop-lobby.jpg)](before/desktop-lobby.jpg) | [![Lobby desktop after](after/desktop-lobby.jpg)](after/desktop-lobby.jpg) |
| How to play | [![How to play phone before](before/phone-tutorial.jpg)](before/phone-tutorial.jpg) | [![How to play phone after](after/phone-tutorial.jpg)](after/phone-tutorial.jpg) | [![How to play desktop before](before/desktop-tutorial.jpg)](before/desktop-tutorial.jpg) | [![How to play desktop after](after/desktop-tutorial.jpg)](after/desktop-tutorial.jpg) |
| First delivery | [![First delivery phone before](before/phone-play.jpg)](before/phone-play.jpg) | [![First delivery phone after](after/phone-play.jpg)](after/phone-play.jpg) | [![First delivery desktop before](before/desktop-play.jpg)](before/desktop-play.jpg) | [![First delivery desktop after](after/desktop-play.jpg)](after/desktop-play.jpg) |
| Reveal | [![Reveal phone before](before/phone-reveal.jpg)](before/phone-reveal.jpg) | [![Reveal phone after](after/phone-reveal.jpg)](after/phone-reveal.jpg) | [![Reveal desktop before](before/desktop-reveal.jpg)](before/desktop-reveal.jpg) | [![Reveal desktop after](after/desktop-reveal.jpg)](after/desktop-reveal.jpg) |
| Wicket | [![Wicket phone before](before/phone-out.jpg)](before/phone-out.jpg) | [![Wicket phone after](after/phone-out.jpg)](after/phone-out.jpg) | [![Wicket desktop before](before/desktop-out.jpg)](before/desktop-out.jpg) | [![Wicket desktop after](after/desktop-out.jpg)](after/desktop-out.jpg) |
| Defend 6 | [![Defend 6 phone before](before/phone-defense.jpg)](before/phone-defense.jpg) | [![Defend 6 phone after](after/phone-defense.jpg)](after/phone-defense.jpg) | [![Defend 6 desktop before](before/desktop-defense.jpg)](before/desktop-defense.jpg) | [![Defend 6 desktop after](after/desktop-defense.jpg)](after/desktop-defense.jpg) |
| Result | [![Result phone before](before/phone-result.jpg)](before/phone-result.jpg) | [![Result phone after](after/phone-result.jpg)](after/phone-result.jpg) | [![Result desktop before](before/desktop-result.jpg)](before/desktop-result.jpg) | [![Result desktop after](after/desktop-result.jpg)](after/desktop-result.jpg) |

[Original reveal clip](before/reveal.mp4) · [New reveal, six and wicket](after/reveal.mp4) · [320 px WebGL](after/webgl.png) · [320 px SVG](after/svg.png) · [Last ball](after/last-320x568.jpg) · [Landscape with safe insets](after/cutout-844x390.jpg) · Tie-break on [phone](after/tie-320.jpg), [short landscape](after/tie-568.jpg) and [desktop](after/tie-1024.jpg)

## Four to win

[Landscape MP4](../../apps/web/public/tutorial/landscape.mp4) · [Portrait MP4](../../apps/web/public/tutorial/portrait.mp4) · [Both posters and WebM alternatives](../../apps/web/public/tutorial/) · [Captions](../../apps/web/public/tutorial/en.vtt) · [Transcript](../../apps/web/public/tutorial/transcript.txt) · [Engine fixture](../../tools/tutorial/fixture.ts)

Regenerate with **`pnpm tutorial`**. Each 46.000 s MP4 has 1,380 H.264 frames at 30 fps, yuv420p, a fast-start header and 48 kHz mono AAC. The 1920×1080 cut is 7,302,567 bytes. The separately composed 1080×1920 cut is 8,001,053 bytes. Both measured −21.6 LUFS and −2.3 dBTP. The score goes from 10 to 14 against 13, following the supplied pairs without rule changes. Kinetic English text and original effects carry the story. No suitable local narrator was available.

[Render and probe notes](../../tools/tutorial/README.md) cover the fallback codecs, sound dip, black-frame checks and 28 decoded review points per orientation. Both MP4s played through muted and with audio enabled in Chrome. The production player loads one cut on play and keeps it through rotation. The browser tests also cover captions, seeking, replay, fullscreen, failure, focus, stopping playback on close and all paths from the challenge to practice.

## Measured performance

Cold local Vite previews with production bundles, identical empty API overrides, fresh contexts in headless Chromium 140.0.7339.16 on Linux and ANGLE Vulkan SwiftShader. [The measurement script](../../tools/check-match.mjs) uses a controlled Easy bot in the test browser only. It plays the toss, 6, wicket, 4, wicket and the same two-run win. Recording and profiling ran separately.

| Lobby resource timing, both viewports | Before | After |
| --- | ---: | ---: |
| Transferred bytes including headers | 575,403 | 448,955 |
| JS transfer | 417,175 | 387,756 |
| JS decoded bytes | 1,431,453 | 1,327,929 |
| Standalone image transfer | 107,060 | 9,326 |
| Video bytes before play | 0 | 0 |
| Six RGBA number stamps, base level | 6 MiB | 1.5 MiB |

Stamp cost is calculated from 512² → 256² pixels per digit, excluding mipmaps, driver overhead and other buffers. Shared lettering, geometry and cached materials, an adaptive resolution cap, demand-driven drawing and deferred networking and tutorial code reduce the cost. The low-power path uses matching SVGs.

| Run | First controls | Reveal frame samples | Median | p95 | Long tasks ≥50 ms | Longest |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [390×844 before](before/phone.json) | 208 ms | 188 | 16.7 ms | 50.0 ms | 61 | 186 ms |
| [390×844 after](after/phone.json) | 132 ms | 273 | 16.7 ms | 16.8 ms | 3 | 102 ms |
| [1440×900 before](before/desktop.json) | 257 ms | 160 | 16.7 ms | 83.3 ms | 117 | 298 ms |
| [1440×900 after](after/desktop.json) | 111 ms | 241 | 16.7 ms | 33.3 ms | 4 | 118 ms |

First controls means the first animation frame with the rendered Play a Friend button. Frame intervals cover REVEAL only. Long tasks span navigation through the result. The old desktop run switched to fallback during slow frames. Both new runs stayed in WebGL. Each row is a single controlled run. Timing varies. The longest desktop task took 118 ms. No physical GPU or mobile performance claim follows from software rendering.

## Rematch resources

The [initial three games](initial-rematches.json) showed post-GC heap increases of 0.89 MB on desktop and 0.85 MB on the phone. Three.js attaches renderer listeners to shared materials, textures and geometry. The final owner now disposes of the GPU resources and listeners on exit. The [repeat under load](loaded-rematches.json) also exercised automatic SVG fallback.

[Final measurements](rematches.json) show desktop heap in MB of 8.42 → 8.87 → 8.83 → 9.02 and phone heap of 8.32 → 8.65 → 8.69 → 8.93 at three consecutive results and the lobby. Each guest had one room socket and one scheduled timer at results. Only the lobby canvas remained after leaving, with zero sockets, timers or playing audio sources. At most one WebGL context per page remained reachable at each sample. This is a short test. It measures JS heap and active audio sources. Browser and GPU memory outside that heap remain unmeasured.

## Test results

| Final check | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Vitest including the 100 simulations | 188 | 0 | 0 |
| Playwright against local dev servers | 30 | 0 | 0 |
| Fresh friend matches with the optimized client | 3 | 0 | 0 |
| Optimized tutorial and renderer checks | 6 | 0 | 0 |
| Two-screen recording with a simultaneous rematch | 1 | 0 | 0 |
| Standalone browsers without a Worker | 3 | 0 | 0 |
| Full-length MP4 plays in Chrome | 4 | 0 | 0 |

The rows overlap in coverage. The replay runs use fresh sessions. The production build, Worker dry run, strict TypeScript checks, formatting and `git diff --check` passed. All eight tutorial assets matched the public originals byte for byte after the build.

The checkout already had React, a shared TypeScript engine, Hono, SQLite Durable Objects and WebSocket multiplayer. The baseline at `d1df624` passed 81 unit and integration tests and 19 browser tests. No baseline assertion failures. The following checks use local data only.

| Layer | Coverage |
| --- | --- |
| Game rules and web | 56 engine tests including both scripted innings and all 36 challenge pairs. 15 web tests for motion, bot decisions and practice. |
| Worker integration | 17 tests in local workerd for guest isolation, room membership, queue handoff, socket replacement, pauses, timeouts, replay, rematch and cleanup. |
| Deterministic simulation | 100 games using seeds 1–100, separate from browser and socket tests. Delayed and reordered snapshots, retries, refresh, reconnect and deadline races use a virtual clock. No failing seeds. A failure prints its seed and action trace. |
| Interactive multiplayer | Two distinct guest contexts per match, four simultaneous browser users in two rooms, and a separate full-room attempt by a third guest with two tabs. Desktop-to-phone and phone-to-phone emulation. The tests inspect received frames and compare the public game on each reveal. |
| Protocol load | 20 local WebSocket clients in ten simultaneous private rooms. 540 state frames, 20 closed sockets, zero remaining active assignments and zero Worker errors in the isolated run. |
| Browser compatibility | Chrome 159.0.8154.58, WebKit 26.0 and Firefox 141.0 completed keyboard practice, both MP4 orientations, captions and seeks with no backend or API requests. Chrome used Tab navigation and checked outlines. WebKit and Firefox used programmatic focus and Enter. All three checked the focused result heading and live status. Bundled Chromium 140 exercised WebM. |

## Reproducing the checks

Run from the repository root after installing the workspace dependencies and local browser runtimes. Keep the dev servers and the optimized preview running as described above. The deterministic practice controls are development-only. Run recordings and measurements separately.

```sh
pnpm lint
pnpm exec tsc --noEmit
VITE_API_URL= VITE_WS_URL= pnpm build
pnpm test
pnpm test:e2e
pnpm --filter @one-wicket/worker exec vitest run test/simulation.test.ts -t 'seed 37$'
node tools/room-load.mjs
LOBBY_URL=http://localhost:4173 pnpm exec playwright test tests/multiplayer.spec.ts -g 'friend match' --repeat-each=3
LOBBY_URL=http://localhost:4173 pnpm exec playwright test tests/tutorial.spec.ts
RECORD_DUEL=1 LOBBY_URL=http://localhost:4173 pnpm exec playwright test tests/recovery.spec.ts -g 'isolated invite'
node tools/browser-check.mjs
node tools/viewports.mjs
node tools/tutorial/verify.mjs --play
node tools/check-match.mjs after
node tools/check-match.mjs after --profile
node tools/rematches.mjs
```

The build includes TypeScript checks and a local Wrangler dry run. Lint uses Prettier. The [Worker notes](../multiplayer-architecture.md) explain the 12 s pick timer, automated moves, three missed decisions, 20 s interruption limit and 40 s cumulative budget per player. See also the [wire protocol](../multiplayer-protocol.md) and [recovery tests](../../tests/recovery.spec.ts).

## Inspection and limits

- The responsive pass covered 320×568, 360×800, 390×844, 430×932, 844×390, 768×1024, 1280×720, 1440×900 and 1920×1080. It included a 47 px simulated cutout, reduced height for a keyboard, changing address-bar height, orientation changes, a 200% root font size, 2× page zoom and a delayed 3D chunk. The active game, numeric controls and score remained in bounds. The script checks selected primary targets against 44 CSS px. Phone input tests included a shifted second tap, a lost outgoing move and a different key before acknowledgement.
- Flat design colors give cream on field 6.69∶1, gold on field 4.77∶1, cream on deep green 13.90∶1 and the large cream digits on cherry red 3.96∶1. These are spot checks of the palette. Focus, accessible names and live regions were inspected programmatically.
- The fresh reviewer joined with both link and code, played the challenge, refreshed a locked move, rematched twice and returned to a completed match. The review caught wrapping names, shifted markers and a clipped first tie-break. The follow-up covers a maximum-length name, 320×568 and 568×320 scorecards, later rounds with a scroll cue, and a keyboard route back to the first row. Reduced motion now shows the scorecard immediately.
- During testing, a browser assertion missed a short result phase. The tests now observe it on animation frames. A second issue occurred when an incoming request replaced the second Rematch button before the other browser pressed it. The concurrency test now holds each real outbound request until both buttons have been pressed, then releases them together. A failed movie also used to strand focus on the hidden player. A regression check covers the move to Try the last ball.
- The local server processes stopped during an early resource check. The check was restarted with a new disposable database. Final logs showed expected 409 responses in rejected room flows, Vite proxy broken pipes during socket interruption, and a local SQLite warning when a scheduled alarm was superseded. There were no Worker errors or HTTP 5xx responses. The failed-media case explicitly blocks the movie request.
- The external design reference was unavailable during the run. The supplied tabletop brief and the existing lobby guided the artwork. All devices were emulated or desktop browser processes. No physical display, speaker, mobile keyboard, native sharing, assistive technology session, separate LAN device, public network or production infrastructure was tested. Traffic and timing numbers describe this machine only.
