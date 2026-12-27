# One Wicket · local review

Open [the optimized game](http://localhost:4173/) while the review servers are running. From a stopped checkout, run **`pnpm dev`** and open [the development lobby](http://localhost:5173/). Use a normal window and a private window. A localhost link stays on this computer. For a second device, use the [trusted LAN instructions](../local-development.md#lan).

- **One over** · Select Practice with Bot → Easy, or Play a Friend → Create room. Paste the copied link into the other profile and select Accept & play.
- **Decider** · Before creating a room, open Match setup → 3 → Customize each match. Set 1, 2 and 5 overs. Apply format, create the room and check the same schedule on the other screen. Split the first two wins and select Next match on both devices. Refresh after one player confirms. That vote should survive.
- **Learn** · How to play → Four to win → Try the last ball. A different 4 beats 13. A different 3 ties it. A matching pick is out. The challenge leaves practice stats untouched.

## Visual review

The comparison starts at `399f326`. The illustrated 3D and fallback balls, lobby composition, toss and impact sounds already worked there. The [earlier art review](initial.md) records their original development. The first pass here kept one-tap starts and added the format, over markers and current objective. The second pass fixed the tightest screens found during play.

| Screen | Before | After |
| --- | --- | --- |
| Home | [Phone](series-before/phone-lobby.jpg) · [desktop](series-before/desktop-lobby.jpg) | [Phone](series/phone-lobby.jpg) · [desktop](series/desktop-lobby.jpg) |
| First choice | [Phone](after/phone-play.jpg) · [desktop](after/desktop-play.jpg) | [Phone](series/phone-play.jpg) · [desktop](series/desktop-play.jpg) |
| Delivery | [Baseline clip](series-before/reveal.mp4) | [Reveal, six and wicket](series/reveal.mp4) · [320 px WebGL](series/webgl.png) · [SVG](series/svg.png) |
| Setup and tutorial | [Previous guide](after/phone-tutorial.jpg) | Setup on [phone](series/setup-390.jpg) and [desktop](series/setup-1440.jpg) · Guide on [phone](series/phone-tutorial.jpg) and [desktop](series/desktop-tutorial.jpg) |
| Short landscape | [Toss](series-before/landscape-toss.png) · [split Decline label](series-before/landscape-replay.png) | [Countdown and overs](series/landscape-toss.jpg) · [replay offer](series/landscape-replay.jpg) |
| 320 px stress test | [Crowded seven-game card](series-before/seven-320.jpg) · [impossible chase](series-before/long-320.jpg) | [Seven visible totals](series/seven-320.jpg) · [six to tie](series/long-320.jpg) |
| Series | [Single result](after/phone-result.jpg) | [First ball](series/play-320.jpg) · [next match](series/next-390.jpg) · [2–0](series/result-568.jpg) · [desktop host](series/desktop-final.jpg) and [phone guest](series/phone-final.jpg) after 2–1 |

The last-ball and seven-game stress panels use synthetic scores and a long name to check layout. The 2–1 result comes from two independently authenticated browsers. Each scorecard puts its own player first. [Side-by-side QA recording](series/duel.mp4) shows the disconnected guest, recovered choice, simultaneous reveal and opposite perspectives on the 4–3 finish. This silent 7.28-second recording uses the animated SVG path at 1680×844, 25 fps. A calibration frame after the clip aligns the captures by wall time.

## Four to win

[Landscape](../../apps/web/public/tutorial/landscape.mp4) and [portrait](../../apps/web/public/tutorial/portrait.mp4) use the [engine fixture](../../tools/tutorial/fixture.ts), original effects, a synthesized crowd and kinetic English text. No suitable local narrator was available. [Captions](../../apps/web/public/tutorial/en.vtt) and [transcript](../../apps/web/public/tutorial/transcript.txt) are available in the player. Run `pnpm tutorial` to render. See [the render guide](../../tools/tutorial/README.md) for dependencies, levels and exports.

| Files in `apps/web/public/tutorial/` | Duration | Video | Audio | Bytes |
| --- | ---: | --- | --- | ---: |
| landscape.mp4 | 46.000 s | 1920×1080 H.264 | AAC | 7,597,384 |
| portrait.mp4 | 46.000 s | 1080×1920 H.264 | AAC | 8,045,920 |
| landscape.webm | 46.008 s | 1280×720 VP9 | Opus | 3,617,414 |
| portrait.webm | 46.008 s | 720×1280 VP9 | Opus | 3,809,385 |

All four files decoded at 30 fps. MP4 uses yuv420p and fast start. Chrome 159 completed 1,380 frames per MP4 both muted and with audio. Review covered 128 decoded frames. The revised rewind keeps the name labels visible. Posters regenerated identically. All eight production tutorial files matched their sources byte for byte.

## Local checks

| Run | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Engine including film fixture | 73 | 0 | 0 |
| Web logic, bot, layout math and result cues | 18 | 0 | 0 |
| Worker integration | 30 | 0 | 0 |
| Worker virtual-clock simulations | 100 | 0 | 0 |
| Development Chromium suite | 33 | 0 | 0 |
| Optimized friend and series journeys, three fresh pairs each | 6 | 0 | 0 |
| Optimized tutorial and offline Play all | 5 | 0 | 0 |
| Fresh 2–1 series after the Play all sound fix | 3 | 0 | 0 |
| Added invitation retry check on the optimized preview | 1 | 0 | 0 |

These runs overlap. In Play all, a player can win the series while losing the last game. The final sound and mascot now use the series winner. The baseline passed 188 checks, lint and build, two full practice games and a two-guest friend game. Final type checks, lint, production build and Worker dry run passed. No deployment or remote test was performed.

- **Browser users** · Up to four isolated guests per concurrency test in two rooms. Mouse and emulated touch, including phone to phone. Verified frame privacy and agreement on every reveal, third-seat rejection, duplicate and stale actions, assigned-player loss, explicit queue switch, both guests leaving, grace expiry, lock recovery, frozen tab, simultaneous Next and rematch, 1/2/5 overs, split wins, 2–1, fresh replay and concession. The independent reviewer also played a 2–0 series and replay.
- **Simulations** · Seeds 1–100 passed with delayed and reordered messages, reconnects, resyncs, retries and deadline races. Failures print the seed and trace. The 720-run, two-innings Worker check drives 239 balls through the virtual clock before a real workerd final delivery after hibernation.
- **Protocol clients** · Ten simultaneous local rooms, 20 clients, 540 state frames. All 20 sockets closed and all assignments cleared. This measures local correctness only.
- **Screens** · 320×568, 360×800, 390×844, 430×932, 844×390, 768×1024, 1280×720, 1440×900 and 1920×1080 plus short and resized views. Checked 44 px targets, names, 200% root text, simulated safe insets and keyboard, rotation, touch jitter, repeated input, reduced motion and delayed or absent WebGL. The 70 series captures had no reported sizing or console errors.
- **Accessibility** · Chrome 159, WebKit 26 and Firefox 141 exercised setup, practice and both film orientations on a standalone static preview without an API. Chrome used Tab and Enter. WebKit and Firefox used programmatic focus and Enter. Checked accessible result names, focus return, status regions, captions and seeking. Cream on field measures 6.69∶1, gold on field 4.77∶1 and large cream digits on red 3.96∶1.

## Performance

The same real-time 6–4 practice win ran on cold local production builds in Chromium 140.0.7339.16 on Linux with ANGLE Vulkan SwiftShader WebGL. The script samples the first frame containing the visible friend control. The phone uses a 390×844 touch viewport and the desktop uses 1440×900. Recording ran separately. These single-run timings vary with local load.

| View | Controls | Intervals sampled | Median | 95th percentile | Long tasks over the run in ms |
| --- | ---: | ---: | ---: | ---: | --- |
| [Baseline phone](after/phone.json) | 132 ms | 273 | 16.7 ms | 16.8 ms | 102, 57, 56 |
| [Final phone](series/phone.json) | 145 ms | 281 | 16.7 ms | 16.8 ms | 56, 82, 65 |
| [Baseline desktop](after/desktop.json) | 111 ms | 241 | 16.7 ms | 33.3 ms | 118, 103, 55, 54 |
| [Final desktop](series/desktop.json) | 98 ms | 241 | 16.7 ms | 33.4 ms | 104, 62, 104, 55, 51, 105, 50, 62 |

Phone controls appeared 13 ms later. Desktop controls appeared 13 ms earlier, but that run recorded eight long tasks compared with four in the baseline. Median reveal time was unchanged.

Lobby transfer fell from 448,955 to 445,990 bytes, including headers. JS went from 387,756 to 381,055 bytes transferred and from 1,327,929 to 1,308,285 decoded. Standalone images stayed at 9,326 bytes. Tutorial video before play stayed at zero. The six 256² RGBA number textures still cost 1.5 MiB at base level, excluding mipmaps and driver overhead. The app now loads the smaller Motion animation feature set and includes all seven SVG ball faces with practice, so an interrupted connection cannot leave blank choices.

The [three-game resource trace](series/rematches.json) covers one room, two mutually agreed rematches and a return home. After collection, desktop heap went from 8.33 to 8.75 MB across results. The touch page went from 8.38 to 9.16 MB. There was one room socket and one timer per result, at most one live WebGL context and no playing source. The lobby had one live renderer per page, no sockets, timers or playing sources. The phone also retained a lost context wrapper. This short sample shows some heap growth and cannot establish long-term stability.

## Reproduce locally

Start `pnpm dev` in one terminal. Use Node 24 and pnpm 10.15.1. Run the first block from the repository root in another terminal. Empty API overrides keep this production build on loopback. The Worker build is a dry run.

```sh
pnpm lint
pnpm test
pnpm test:e2e
VITE_API_URL= VITE_WS_URL= pnpm build
DEV_WORKER_URL=http://127.0.0.1:8787 pnpm preview
```

With the optimized preview running, use another terminal. Run recording and performance checks separately. The render and video checks require FFmpeg and ffprobe. The cross-browser script also needs Google Chrome, Playwright WebKit and Firefox.

```sh
export LOBBY_URL=http://localhost:4173
pnpm exec playwright test tests/multiplayer.spec.ts tests/recovery.spec.ts -g 'custom series|friend match, simultaneous' --repeat-each=3
pnpm exec playwright test tests/tutorial.spec.ts
RECORD_DUEL=1 pnpm exec playwright test tests/recovery.spec.ts -g 'isolated invite'
node tools/room-load.mjs
node tools/browser-check.mjs
node tools/series-views.mjs
node tools/viewports.mjs
node tools/tutorial/verify.mjs --play
node tools/rematches.mjs
node tools/check-match.mjs series
node tools/check-match.mjs series --profile
ffmpeg -ss 7.12 -t 8 -i /tmp/wicket/series.webm -c:v libx264 -pix_fmt yuv420p -movflags +faststart -an /tmp/series-reveal.mp4
```

Create `/tmp/wicket` first if needed for the recording. Trim positions depend on the local speed of each run. The browser suite uses a local Worker. The protocol load check starts its own disposable Worker. To run the seeded suite independently, use `pnpm test:worker`. The raw galleries are in `/tmp/series/finalviews` and `/tmp/series/last-sizes` on this machine. Use `REVIEW_DIR` with the corresponding viewport script to choose another location.

## Findings and limits

The earlier local service process stopped mid-run. Five lobby tests got connection refusals and the run was interrupted. The complete 33-test run above used restarted servers. A rebuild also left a tab referencing an obsolete lazy chunk. Reload the lobby after replacing a build. The external reference was unavailable, so the existing illustration system and brief guided the review.

One rematch profiling attempt overlapped other work and failed to reach the guest confirmation screen. The Worker logged an 8.96 s guest request against an 8 s client timeout. The separate resource run passed. An added regression deliberately drops the initial guest request and checks that **Try again** restores the same schedule and code and **Leave** takes no seat. This targeted test passed against the optimized preview. Negative cases include intentional request failures and HTTP 409 responses for unavailable rooms. Local workerd warned about a superseded SQLite alarm. No HTTP 5xx responses appeared in the final Worker log.

Phone sizes and touch were emulated. No physical handset, hardware GPU, physical speaker, screen reader, real mobile network, separate LAN device, Internet guest session or production service was tested. A fresh load still needs the web app files. The practice test switches the browser offline before opening setup and verifies the six images, over history, a full three-match schedule, stats and replay.
