# Cloudflare setup

## Local runtime

[wrangler.jsonc](../apps/worker/wrangler.jsonc) binds MATCHMAKER to Matchmaker and ROOMS to GameRoom. The v1 migration uses `new_sqlite_classes` for both. Wrangler creates local namespaces on demand. The application uses SQLite-backed Durable Object KV for synchronous state writes. There is no D1 database, schema import, or application migration command.

Vite forwards HTTP and WebSocket requests under `/api` to local Wrangler on port 8787. Guest credentials come from Workers Web Crypto and need no shared secret or external account. The [development defaults](../apps/web/.env.development) are public. Keep local overrides, cookies, credentials and Wrangler state out of Git.

[Local commands and two-device instructions](local-development.md) · [Room lifecycle](multiplayer-architecture.md) · [Protocol](multiplayer-protocol.md)

## Backend deployment

`pnpm build` type-checks both applications, builds the static client in `apps/web/dist` and uses Wrangler's local dry run to bundle the Worker in `apps/worker/dist`. The command does not publish either artifact.

Run these commands from the repository root. Use `pnpm --filter @one-wicket/worker exec wrangler login` if needed. Check the account and Worker name before the final command, which publishes the backend.

```sh
pnpm --filter @one-wicket/worker exec wrangler whoami
pnpm test:worker
pnpm --filter @one-wicket/worker build
pnpm --filter @one-wicket/worker exec wrangler deploy --config wrangler.jsonc
```

Save the HTTPS origin printed by Wrangler. Open `/api/health` on that origin to check for HTTP 200 and `{"ok":true}`. The Worker root returns a JSON 404 because it serves only the API. Retain the v1 migration history and append new migrations for future class changes.

## Vercel frontend

Each fork can use its own domains without editing the client or Worker code. Replace the example URLs below with origins you control. An origin includes the scheme, hostname and optional port. Omit paths, query strings and trailing slashes.

1. Import the repository into Vercel and select `apps/web` as the root directory. Use the Vite preset, `pnpm build` and output directory `dist`. Include files outside the root directory so the build can resolve `packages/shared` and `packages/game-engine`. The [Vercel rewrite](../apps/web/vercel.json) lets players open and reload `/room/:code` links.
2. In [Vercel environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables), set `VITE_API_URL=https://your-worker.your-subdomain.workers.dev` for Production. Deploy the web project. Rebuild after changing the value because [Vite embeds it at build time](https://vite.dev/guide/env-and-mode.html). Never put tokens or secrets in a `VITE_*` variable.
3. In [Cloudflare Workers & Pages](https://developers.cloudflare.com/workers/configuration/environment-variables/#add-environment-variables-via-the-dashboard), open the Worker, then **Settings → Variables and Secrets**. Add a text variable named `ALLOWED_ORIGINS` with the exact frontend origin, for example `https://your-game.vercel.app`. Save and deploy the change. [Wrangler keeps dashboard variables](https://developers.cloudflare.com/workers/wrangler/configuration/#source-of-truth) across releases through `keep_vars`.
4. For multiple trusted frontend domains, separate them with commas, for example `https://play.example.com,https://your-game.vercel.app`. Remove retired domains. An empty list permits only same-origin browser access. Wildcards and suffixes do not match. Use a separate Worker and a stable preview domain when testing untrusted contributions.

### How requests are routed

| Browser operation | Example destination |
| --- | --- |
| Create or restore a guest | `https://your-worker.your-subdomain.workers.dev/api/guest` |
| Find an opponent | `wss://your-worker.your-subdomain.workers.dev/api/ws/queue` |
| Open an invitation | `https://your-game.vercel.app/room/ABCD2345` |

The client derives the socket URL from the API URL. Set `VITE_WS_URL` only for a different socket port on the same hostname with matching transport security. To build locally with your own production values, copy [`.env.production.example`](../apps/web/.env.production.example) to `apps/web/.env.production` and edit it. Git ignores this file. Vercel needs its own settings. For hosting that already proxies both HTTP and WebSockets under `/api`, leave both variables unset.

### Verify the connection

Open a normal browser window and a private window. Save different guest names, create a friend room and open the invitation in the other window. Reload during the match and confirm the same guest returns. Check these symptoms in the browser's Network panel.

| Symptom | Check |
| --- | --- |
| API requests go to the frontend host and return 404 | Set `VITE_API_URL` in the correct Vercel environment and rebuild. |
| HTTP 403 or failed preflight | Compare the browser's exact `location.origin` with `ALLOWED_ORIGINS`. Check the active Worker deployment. |
| HTTP 401 or a different guest on reload | The browser must accept the Worker's HttpOnly cookie. Separate HTTPS hosts use [partitioned cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies/Partitioned_cookies). If browser policy blocks them, use a same-origin HTTPS proxy that supports WebSocket upgrades. |
| Room refresh returns 404 | Check that the Vercel project root contains `vercel.json`. |

## Cloudflare references

- [Hibernating WebSockets and attachments](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
- [SQLite-backed storage](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
- [Alarm scheduling and retries](https://developers.cloudflare.com/durable-objects/api/alarms/)
- [Workers Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/write-your-first-test/) and [test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/)
- [Single-page application routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)
