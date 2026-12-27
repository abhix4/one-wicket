# Local multiplayer

Use Node 24 and pnpm 10.15.1 from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm dev
```

Open [One Wicket](http://localhost:5173/) after both Vite and Wrangler are ready. [Health check](http://localhost:5173/api/health) should return `{"ok":true}`. The checked-in defaults need no account, token, database setup or remote service. Bundled assets and audio work locally. The first launch installs local SQLite namespaces under the Worker's ignored `.wrangler` directory. Stop both processes with Ctrl+C.

## Optional overrides

- Vite proxies HTTP and WebSockets to `DEV_WORKER_URL` from [`apps/web/.env.development`](../apps/web/.env.development). To use another local Worker port, override that URL in `apps/web/.env.development.local` and start Wrangler on the matching port.
- To test direct requests from `http://localhost:5173`, copy [`apps/worker/.dev.vars.example`](../apps/worker/.dev.vars.example) to `apps/worker/.dev.vars` and set `VITE_API_URL=http://localhost:8787` in `apps/web/.env.development.local`. Keep the same hostname on both ports so local HTTP cookies work. Restart both servers after editing the files.
- Browser tests and screenshots accept `LOBBY_URL` to select an existing web server. For separate production hosts, see [Vercel and Cloudflare setup](cloudflare-setup.md#vercel-frontend).

## Two players

1. Open one normal window and one private window, or use two separate browser profiles. Two ordinary tabs share a guest cookie and cannot play each other. The newest connection takes over the same seat.
2. Use **Guest profile** to choose distinct names and avatars. Skipping this step gives each session a generated nickname.
3. Click **Casual Match** in both windows. The first player in the queue calls odd or even. Try Even, then pick 6 and 2. The first player can choose **Bat first**.
4. Pick 6 against 1 for a six, then 3 against 3 for a wicket. During the next innings the second player needs 7. Score 4 against 1, then match 5s. Both screens should show a two-run win for the first player.
5. Request **Rematch** and accept in the other window. Refresh one window after selecting a ball. Its pick stays locked while the other player sees only that a pick was made. To test a longer interruption, close that window and reopen its room URL in the same browser profile within 20 seconds.
6. Exit and return both players to the lobby. For a quick private match, use **Play a Friend** → **Create room**. For a series, first open **Match setup** → **3** → **Customize each match**. Choose 1, 2 and 5 overs, then **Apply format** → **Create room**. Paste the link into the other session or type the code on its friend screen and choose **Join**. Review the schedule and choose **Accept & play**. The host calls the toss. For a decider, split the first two wins, choosing **Next match** on both screens between games.
7. From the lobby select **Practice with Bot** for a local game. You can run just the web app with `pnpm dev:web` and no Worker.

## LAN

On a trusted local network, start the Worker and web client in separate terminals in place of `pnpm dev`.

```sh
pnpm --filter @one-wicket/worker dev
pnpm --filter @one-wicket/web exec vite --host 0.0.0.0
```

On both devices use the development machine's LAN address, for example `http://192.168.1.20:5173/`. Open the host page using that same address before copying its invitation. Allow inbound TCP 5173 only on the trusted network. Leave 8787 on loopback. Use the room code if the browser restricts clipboard access or native sharing on HTTP. HTTP traffic on the LAN is unencrypted. Never expose the dev server publicly.

## Verification

```sh
pnpm test
pnpm test:worker
pnpm test:e2e
pnpm build
```

Vitest runs the engine, renderer, bot and Worker suites. Cloudflare's runtime plugin runs the Hono routes, real Durable Objects, alarms and sockets in workerd. Tests advance persisted deadlines through the runtime test API. Playwright starts or reuses the local servers and uses independent Chromium contexts. With servers already running, set `LOBBY_URL` to override the test origin. Practice's deterministic fixtures require the Vite dev server. For a separate optimized frontend, use `pnpm build:local` and then `DEV_WORKER_URL=http://127.0.0.1:8787 pnpm preview` while the Worker runs. Open port 4173. The [QA report](review/README.md) includes browser, simulation, media and performance checks.

With both servers running, `node tools/capture-online.mjs` saves screenshots and a silent side-by-side MP4 under [docs/multiplayer](multiplayer/README.md). It requires FFmpeg with libx264. Use `--fallback` to exercise the illustrated low-power renderer. The capture creates temporary local guests. No invitations are sent externally.
