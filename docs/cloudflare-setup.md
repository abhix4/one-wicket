# Cloudflare setup

## Local runtime

[wrangler.jsonc](../apps/worker/wrangler.jsonc) binds MATCHMAKER to Matchmaker and ROOMS to GameRoom. The v1 migration uses `new_sqlite_classes` for both. Wrangler creates local namespaces on demand. The application uses SQLite-backed Durable Object KV for synchronous state writes. There is no D1 database, schema import, or application migration command.

Vite serves the browser and forwards HTTP and WebSocket requests under `/api` to local Wrangler on loopback port 8787. Only the origin serving the browser should be used for API requests. Wrangler runs with `--local`. Guest credentials come from Workers Web Crypto and need no shared secret or external account. Do not commit local state, cookies, credentials, or environment files.

[Local commands and two-device instructions](local-development.md) · [Room lifecycle](multiplayer-architecture.md) · [Protocol](multiplayer-protocol.md)

## Build and future release

`pnpm build` type-checks both applications, builds the static client in `apps/web/dist` and uses Wrangler's local dry run to bundle the Worker in `apps/worker/dist`. The command does not publish either artifact.

A future release needs an authorized Cloudflare account with Durable Objects enabled, a reviewed namespace migration, a target environment and an HTTPS domain. Serve the web build as same-origin static assets with single-page application fallback for `/room/*`. Keep `/api/*` and its WebSocket upgrades routed to the Worker. Preserve the public origin for request checks and use secure cookies on HTTPS. Confirm limits, regional latency, session expiration, disconnect behavior, abuse protection and retention with independent devices before release. Retain the v1 migration history and append new migrations for future class changes.

## Cloudflare references

- [Hibernating WebSockets and attachments](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
- [SQLite-backed storage](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
- [Alarm scheduling and retries](https://developers.cloudflare.com/durable-objects/api/alarms/)
- [Workers Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/write-your-first-test/) and [test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/)
- [Single-page application routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)
