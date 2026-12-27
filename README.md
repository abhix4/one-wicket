# One Wicket

Play hand cricket in your browser against a friend, a bot, or another player online. No sign-up required.

**[Play One Wicket](https://wicket-one.abhii.space/)**

[![Play One Wicket online](apps/web/public/og-image.jpg)](https://wicket-one.abhii.space/)

## How to play

Choose **Practice with Bot**, **Play a Friend**, or **Casual Match**. In Quick play, each side gets six balls and one wicket.

1. **Toss.** One player calls odd or even. Both pick a number from 1 to 6. If the sum matches the call, the caller wins. The winner chooses who bats first.
2. **Pick a number.** On each ball, both players secretly choose from 1 to 6.
3. **Score runs or take a wicket.** If the numbers differ, the batter scores their pick. If they match, the batter is out and the innings ends.
4. **Chase the score.** Switch roles when the first batter is out or runs out of balls. Beat their score to win. If you tie, play one ball each until someone wins.

For example, if you bat and pick **6** while the bowler picks **4**, you score six runs. If you both pick **6**, you’re out.

## Project structure

| Directory | Contents |
| --- | --- |
| [`apps/web/`](apps/web/) | React and Vite client, game screens, and animations |
| [`apps/worker/`](apps/worker/) | Cloudflare Worker for matchmaking and live multiplayer rooms |
| [`packages/game-engine/`](packages/game-engine/) | Rules, scoring, and match state |
| [`packages/shared/`](packages/shared/) | Types and validation for multiplayer messages |
| [`tests/`](tests/) | Playwright browser tests and screenshot scripts |

## Contributing

Fork the repo, clone your fork, and create a branch. With Node.js 24 and pnpm 10.15.1, run these commands from the repo root.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:5173](http://localhost:5173/). To play both sides of a match, open the game in a normal window and a private window.

Before opening a pull request, add or update tests and run the checks.

```sh
pnpm exec playwright install chromium  # First run only
pnpm lint
pnpm test
pnpm test:e2e
pnpm build
```

Describe what changed and how you tested it. Include screenshots for visual changes.
