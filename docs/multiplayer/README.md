# Multiplayer review

[Watch the two-browser match](match.mp4) · [Setup and test instructions](../local-development.md) · [Architecture](../multiplayer-architecture.md)

Both guests connect to local Wrangler through separate browser contexts. The recording shows a casual match, a six, two wickets, a two-run victory and the rematch countdown. It uses the low-power renderer and is silent. The game itself includes the original sound effects.

| Stage | Desktop, 1280 × 844 | Mobile, 390 × 844 |
| --- | --- | --- |
| Friend menu | [Desktop](desktop/01-friend.png) | [Mobile](mobile/01-friend.png) |
| Waiting room and invitation | [Desktop](desktop/02-invite.png) | [Mobile](mobile/02-invite.png) |
| Casual search | [Desktop](desktop/03-search.png) | Second guest joins the queue |
| Match found | [Desktop](desktop/04-found.png) | [Mobile](mobile/04-found.png) |
| Toss | [Desktop](desktop/05-toss.png) | [Mobile](mobile/05-toss.png) |
| First innings | [Desktop](desktop/06-first.png) | [Mobile](mobile/06-first.png) |
| Simultaneous reveal | [Desktop](desktop/07-reveal.png) | [Mobile](mobile/07-reveal.png) |
| Wicket | [Desktop](desktop/08-out.png) | [Mobile](mobile/08-out.png) |
| Innings break | [Desktop](desktop/09-interval.png) | [Mobile](mobile/09-interval.png) |
| Chase | [Desktop](desktop/10-chase.png) | [Mobile](mobile/10-chase.png) |
| Match result | [Desktop](desktop/11-result.png) | [Mobile](mobile/11-result.png) |
| Rematch request | [Desktop](desktop/12-rematch.png) | [Mobile](mobile/12-rematch.png) |

![Simultaneous reveal from the batter's seat](desktop/07-reveal.png)

## File inventory

| Area | Added | Updated |
| --- | --- | --- |
| Workspace | [Shared schemas and event types](../../packages/shared/src/index.ts) and package manifest | Root package scripts, workspace configuration, lockfile, ignore rules |
| Worker | [Hono API](../../apps/worker/src/index.ts), [Matchmaker](../../apps/worker/src/Matchmaker.ts), [GameRoom](../../apps/worker/src/GameRoom.ts), [state and timing](../../apps/worker/src/state.ts), [socket helpers](../../apps/worker/src/common.ts), Wrangler, Vitest, TypeScript and package configuration | Existing game-engine package reused unchanged |
| Client | [Transport](../../apps/web/src/features/multiplayer/client.ts), [guest editor](../../apps/web/src/features/multiplayer/Editor.tsx), [online screens](../../apps/web/src/features/multiplayer/Online.tsx), [match adapter](../../apps/web/src/features/multiplayer/OnlineGame.tsx), avatar mapping, online CSS and [controller type](../../apps/web/src/features/practice/controller.ts) | App, Header, Panel, Practice, Pitch, Flight, Toss, Score, useMatch, web package and Vite proxy |
| Verification | [Workers tests](../../apps/worker/test/game.test.ts), [browser tests](../../tests/multiplayer.spec.ts), [capture script](../../tools/capture-online.mjs), screenshots and MP4 | Lobby assertions for live modes and guest editing, deterministic practice clock |
| Documentation | [Architecture](../multiplayer-architecture.md), [protocol](../multiplayer-protocol.md), [development](../local-development.md), [Cloudflare setup](../cloudflare-setup.md), this gallery | [README](../../README.md) |
