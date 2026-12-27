# Multiplayer architecture

The browser has two ways to drive the same pitch. Practice runs the TypeScript engine locally. In an online game, a room is the sole writer of match state. The browser maps its assigned seat to the near side of the pitch and sends intentions.

```mermaid
flowchart LR
  A[Desktop browser] -->|HTTP and WebSocket| W[Hono Worker]
  B[Mobile browser] -->|HTTP and WebSocket| W
  W -->|Session, admission, queue| M[Matchmaker]
  M -->|Reserve both seats| G[GameRoom per code]
  W -->|Room WebSocket| G
  M --- S[(SQLite sessions and assignments)]
  G --- R[(SQLite room snapshot and alarm)]
  G --> E[Shared game engine]
  P[Local bot practice] --> E
```

## Guest and room admission

The [Worker](../apps/worker/src/index.ts) issues an opaque random HttpOnly session cookie. Its 24-hour lifetime is enforced by the server. The public player ID is independent of the credential. Names and avatar choices are validated on save and copied into the room at admission. An avatar change applies to future matches. The Worker checks the browser origin before mutations and socket upgrades. Separate HTTPS frontends must be [explicitly allowed](cloudflare-setup.md#vercel-frontend) and receive a partitioned cookie. Durable Object requests are constructed afresh from the verified player. The browser cannot set a seat through a header or message.

The [Matchmaker](../apps/worker/src/Matchmaker.ts) is the single directory for guest records, assignment pointers and one casual queue. Each queued ticket belongs to a hibernatable socket. Admission checks the player's current assignment and live tickets, then serializes the room reservation across the RPC with `blockConcurrencyWhile`. Two tabs cannot enqueue the same guest twice. Each new guest pairs with the earliest available ticket with the same match count, finish rule and uniform overs setting. Neither a timer nor an empty queue changes the format or creates a bot. Cancellation and socket closure remove live tickets. A connected player can wait indefinitely. An assignment that missed delivery to the browser can be recovered through the next guest request.

Private hosts receive eight random characters from a 32-character alphabet. Room creation checks for collisions inside the target object and retries up to five times. Creation, preview and join share a limit of 20 attempts per guest and 100 per client address per minute. A preview returns the format and series ID from the room. Only a vacant friend seat accepts a new guest. Acceptance binds to the previewed ID, with a compatibility exception for old Quick play clients. The code survives name edits and becomes the URL for both players.

## Room lifecycle

```mermaid
stateDiagram-v2
  [*] --> Waiting
  Waiting --> Closed: unused invite or failed handoff
  Waiting --> Starting: two connected ready seats
  Starting --> Call: three seconds
  Call --> Pick: odd or even
  Pick --> Locked: two picks
  Locked --> Reveal: server deadline
  Reveal --> Role: toss
  Role --> Pick: first innings
  Reveal --> Result: delivery
  Result --> Pick: another ball
  Result --> Interval: wicket or innings limit
  Interval --> Pick: chase or sudden death
  Result --> Between: match won, series unfinished
  Between --> Starting: both ready and connected
  Between --> Complete: concession or grace expiry
  Result --> Complete: decided series
  Complete --> Starting: replay accepted
  Complete --> Closed: retention elapsed
  Closed --> [*]
```

The [GameRoom](../apps/worker/src/GameRoom.ts) verifies the current socket key. Its [command handler](../apps/worker/src/commands.ts) checks the series, match and delivery IDs, seat, phase and deadline before applying a move. It uses the [game engine](../packages/game-engine/src/index.ts) for every scoring decision. The room records up to 512 accepted commands for this match with the originating seat. This covers a full 20 overs per player and bounds memory use during repeated sudden death. Identical retries receive a fresh participant view without changing the score or version.

Each completed match contributes one scorecard. The [series rules](../packages/game-engine/src/series.ts) decide when a majority ends play or when the full schedule is complete. Between matches the room keeps the current game visible with status `COMPLETE` and an undecided series. Both readiness flags reset. Connected players may review the scorecard without a move clock. Both confirmations survive a refresh and the next game starts only when both players are present. Each new match gets a fresh toss, match ID and disconnect budget. A replay also gets a fresh series ID, zero wins and an empty scorecard list. The room, players, increasing version and agreed schedule persist.

The [state projection](../apps/worker/src/state.ts) constructs an allow-listed view for each seat. Until reveal, the opponent's pick is null in every response, including reconnects. The game keeps public delivery history in canonical seat order. Clients discard duplicate versions and estimate server time from a sync round trip. Reveal and result have a small presentation buffer. A late client catches up to the current phase. The server never waits for an animation acknowledgement.

## Time and failure handling

- The two SQLite-backed namespaces use synchronous Durable Object KV storage. Each room persists the series, readiness, participants, socket keys, engine state, deadlines, lock state, missed decisions, disconnect budget, recent actions and rematch status. Socket attachments identify the connection across hibernation. A new connection replaces an older one for the same seat.
- Each room schedules its nearest deadline. Alarms and incoming actions check persisted timestamps. A duplicate alarm sees the next timestamp and cannot score a ball twice. Queue cleanup uses an ordered guest expiration index and short-lived rate buckets. No interval runs inside either object.
- A number is due in 12 seconds. Toss and role choices allow 10 seconds. Missing a number produces a uniform random pick. Missing the call produces random parity. Missing a role defaults to batting. A manual decision resets that player's consecutive misses. Three misses forfeit the unfinished series. If both forfeit together the room closes without a winner.
- Loss of a socket during play pauses the clock, including any locked choices. Each interruption allows up to 20 seconds, capped at 40 total per player per match through the following intermission. Reconnecting with the same cookie restores the seat and resumes the remaining duration. A connected opponent wins by forfeit when grace runs out. Completed scorecards are preserved. Two absent players receive no victory.
- A waiting invitation lasts 15 minutes. After pairing, both guests have 20 seconds to connect and become ready. If a socket disappears during reservation, the remaining guest keeps their place in the queue. If a player cancels after assignment or misses the connection deadline, the room closes and the waiting casual client resumes its search. A rematch request waits 30 seconds. Unused results and expired invitation notices are removed after five minutes. The directory validates stale assignment pointers against the room on the next request.
- The [Zustand transport](../apps/web/src/features/multiplayer/client.ts) uses exponential backoff with jitter. It syncs when a tab returns and probes once if a due update is missing. Normal operation uses no heartbeat. The [view adapter](../apps/web/src/features/multiplayer/OnlineGame.tsx) supplies the same match components used by practice.

## Local fault checks

Run `pnpm test:worker` for the local workerd integration suite and [100 virtual-clock matches](../apps/worker/test/simulation.test.ts) covering all six over presets. The [series cases](../apps/worker/test/series.test.ts) exercise consent, queue compatibility, old storage, intermission recovery, stale requests and two full 120-ball histories. The simulations feed the room's actual commands, clock transitions and private snapshots to two simulated recipients with delayed and reordered messages. They exercise retries, refresh, overlapping absences, automatic picks, late actions and simultaneous rematch requests. A failure includes the seed and action trace. To replay seed 37 alone, run the following command.

```sh
pnpm --filter @one-wicket/worker exec vitest run test/simulation.test.ts -t 'seed 37$'
```

Run `node tools/room-load.mjs` with Node 24 on Linux or macOS to play ten concurrent rooms using 20 WebSocket clients. The script starts its own loopback Worker with an empty environment file and disposable storage. It verifies both guests' views, hidden moves, scorelines, winners, socket closure and session release, then stops the Worker. These are local protocol clients and virtual players. Browser journeys are tested separately.

## Limits

There is a single global queue and guest directory. Admission is serialized across room reservation, so this design favors correctness at modest traffic. Cross-object RPCs are not a distributed transaction. A runtime failure mid-reservation can leave an unused room until its timeout. An abrupt socket loss can take time for the network to detect. Grace begins when the room detects the loss. Losing the cookie loses access to a seat. There is no account recovery, ranked history, database of profiles or bot substitution. Tests cover local workerd and Chromium with emulated viewports. Production latency, load, device frame rates and native share dialogs need testing on the target infrastructure.
