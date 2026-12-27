# One Wicket wire protocol

The [shared Zod definitions](../packages/shared/src/index.ts) are the machine-readable contract. The browser and Worker validate incoming JSON. Requests and WebSocket upgrades use the browser's HttpOnly guest cookie. The Worker accepts the same origin and [explicitly configured frontend origins](cloudflare-setup.md#vercel-frontend). Never put a credential in an invitation, socket URL, event, screenshot or log.

## HTTP

| Request | Response or effect |
| --- | --- |
| GET `/api/health` | Returns `{"ok":true}` |
| POST `/api/guest` | Creates or restores a guest and returns public player data and an active code if present |
| PUT `/api/guest` | Accepts only name and avatar. Returns the updated player |
| POST `/api/rooms` | Accepts `{format}` or an empty request for Quick play. Returns `ROOM_CREATED` and the code |
| GET `/api/rooms/{code}` | Guest preview of the immutable `{format, seriesId}`. Does not reserve a seat. Full, expired and closed rooms return an error |
| POST `/api/rooms/{code}/join` | Accepts `{seriesId}` from the preview. Reserves the second seat or confirms existing membership |
| POST `/api/rooms/{code}/leave` | Idempotent exit by a verified player. Send the current `matchId` and `seriesId` query parameters. An exit without IDs can cancel only a waiting room |
| GET `/api/ws/queue` | WebSocket upgrade for matchmaking |
| GET `/api/ws/{code}` | WebSocket upgrade for an admitted participant |

The profile name has 2–14 ASCII letters or digits with optional single spaces, underscores or hyphens between groups. Avatar values are `player`, `bat`, `ball` and `cup`. Room codes exclude 0, 1, I and O. A room code identifies a destination. The guest cookie proves which participant is connecting.

## Format and consent

The following friend schedule is a best of three with a longer decider.

```json
{"matches":3,"finish":"bestOf","overs":[1,2,5]}
```

The number of matches must be 1, 3, 5 or 7. Provide exactly one integer from 1 to 20 for each match, in order. Each player gets that many overs of six deliveries and one wicket. A best of ends at a majority. A multi-match series can instead specify `"finish":"all"` to play the entire schedule. Casual tickets require a uniform schedule. Malformed settings fail validation. Once a room exists, no message can change its settings.

Quick play uses `{"matches":1,"finish":"bestOf","overs":[1]}`. Guests can omit the series ID only for this original format. A supplied ID must always match. An old saved room without settings gets a new series ID on first read and keeps its match ID, progress and outstanding locks.

## Client messages

Every text message is a strict object with `type` and a UUID `actionId`. The limit is 1,024 characters. Use a new ID for each new decision. Include `seriesId` on every message with `matchId`. Retrying an accepted command from the same seat within the current match's last 512 actions returns `STATE_SYNC` with the original acknowledgement. Reusing an accepted ID with a different payload or seat returns `STALE`. A fresh toss invalidates packets for any previous match.

| Type | Additional fields and rules |
| --- | --- |
| JOIN_QUEUE | Optional format, defaults to Quick play. The server pairs identical formats only |
| LEAVE_QUEUE | Cancel this socket's ticket or waiting assignment |
| JOIN_ROOM / REQUEST_STATE_SYNC | None. Request the current participant view |
| PLAYER_READY | matchId. Sent automatically after the browser receives its seat |
| CHOOSE_ODD_EVEN | matchId, call equal to Odd or Even. Seat 0 only |
| SELECT_NUMBER | matchId, deliveryId, number from 1 through 6. One per seat |
| CHOOSE_ROLE | matchId, role equal to Bat or Bowl. Toss winner only |
| NEXT_MATCH | matchId. Confirm once between games. Two ready, connected players trigger a fresh toss |
| REQUEST_REMATCH | matchId. After the series ends, offer to replay the same format or accept a simultaneous offer |
| ACCEPT_REMATCH / DECLINE_REMATCH | matchId. Only the other seat may answer |
| LEAVE_MATCH | matchId. Leaves the room and concedes an unfinished match or series, including between games |

## Server messages

| Type | Payload or meaning |
| --- | --- |
| CONNECTED | serverTime |
| QUEUE_JOINED / QUEUE_LEFT | since in milliseconds for entry. No fields on cancellation |
| MATCH_FOUND / ROOM_CREATED | code. Creation is returned over HTTP |
| ERROR | error from the shared error catalogue. No state or submitted value |
| PLAYER_JOINED / PLAYER_READY | Membership changed or a seat became ready |
| MATCH_STARTING / TOSS_STARTED | Countdown or caller's decision |
| TOSS_RESULT / ROLE_ASSIGNED | Revealed sum and winner or the first innings |
| INNINGS_STARTED / TURN_STARTED | New innings or new delivery |
| SELECTION_LOCKED / OPPONENT_READY | Own accepted pick or another seat's readiness |
| REVEAL_MOVES / DELIVERY_RESULT | Simultaneous move display or scored delivery |
| INNINGS_ENDED / MATCH_ENDED | Interval, tie, final result or closure |
| OPPONENT_DISCONNECTED / OPPONENT_RECONNECTED | Updated grace and paused or resumed clock |
| REMATCH_REQUESTED / REMATCH_ACCEPTED / REMATCH_DECLINED | Pending offer, reset match or declined, timed-out or unavailable request |
| STATE_SYNC | Current state including the recipient's own lock |

All events from PLAYER_JOINED through STATE_SYNC use `{ type, serverTime, state, ack? }`. The optional acknowledgement echoes the sender's action ID. Times are Unix milliseconds. A snapshot contains the following fields.

- `code, mode, matchId, version, seat, players, ready, status` identify the match and its participant view. The version increases on mutations and stays unchanged on reads.
- `series` contains `id, format, index, matchId, wins, cards, winner, conceded`. The index is zero-based. The two match IDs agree. Each completed card includes the match ID, winner and all innings with batter, runs (`score`), balls and wicket. Sudden-death rounds stay on the same card. A forfeit sets the winner and conceding seat without adding unplayed results or overwriting the previous winner.
- A room with `status: "COMPLETE"` and `series.winner: null` is waiting between games. The two `ready` flags reset for this screen. Replay creates a new series ID with zero wins and no cards.
- `game` includes phase, turn, redacted picks, call, toss, innings and winner. Innings include batter, score, limit, target and a history of moves, runs and wickets. Arrays are ordered by seat 0 then seat 1. For each scoring result the most recent history entry is authoritative.
- `deliveryId, locked, automatic, startedAt, deadline, nextPhase` describe the current action or presentation. nextPhase is populated for reveal and result. A locked pick remains hidden from the opponent through LOCKED.
- `disconnects, pauseLeft, remaining` carry per-seat grace deadlines, cumulative milliseconds available at the start of the next interruption and the frozen phase duration left in milliseconds. A current interruption uses its absolute `disconnects` deadline. The server charges elapsed time to the absent seat on return.
- `offer, notice, forfeit` carry the rematch requester, lifecycle notice and reason for a forfeit. Absence is represented by null.

A client ignores packets from replaced sockets and state versions it has already presented. After reconnect it restores the current view. It may retry an unacknowledged pick with its original action ID only if the same match and delivery still need that seat's pick and the clock is running. No client sends scores, winner declarations, animation coordinates or timer ticks.
