# Four to win

From the workspace root run `node tools/tutorial/render.mjs`. This requires the existing pnpm workspace, Node 24, Playwright Chromium, FFmpeg with libx264, libvpx-vp9, AAC and Opus, and ffprobe. Allow several minutes. No running game server or external assets are needed.

The command runs the fixture tests first. It then bundles a private Vite entry in memory and streams 1,380 fixed-step frames per cut from Chromium to FFmpeg. Output replaces only the two MP4s, two WebMs and two WebP posters in `apps/web/public/tutorial/`. English captions and the transcript are maintained beside them in `en.vtt` and `transcript.txt`. Update both if the timeline changes.

- `fixture.ts` plays the toss, first innings and chase through the real engine. Script pairs use batter then bowler. The engine always uses you then Mira. The challenge only needs the five completed chase deliveries and a target. Its sixth delivery is independent of the film.
- `film.mjs` lays out portrait and landscape independently. It uses the game’s SVG ball prints, projected with the game’s flight angles, the React stumps and mascot components, and the bundled Outfit font.
- `cues.mjs` schedules the game’s effects on an offline audio clock. The synthetic crowd rises with the chase and drops out just before the last flip. The text carries the narration. No music, recording downloads or external voice service are used.
- `node tools/tutorial/render.mjs --proof` exports stills, posters and 48 kHz signed 16-bit mono PCM to a fresh temporary folder. `--remix` replaces only the audio in the four existing videos while preserving their encoded frames.
- `node tools/tutorial/verify.mjs` probes all four files, decodes the streams, checks for black frames, clipping and misplaced silence, and writes contact sheets of the encoded MP4s to a temporary folder. Add `--play` for two uninterrupted playback passes in locally installed Google Chrome, switching which cut is muted. The in-app controls are covered separately by `tests/tutorial.spec.ts`.

## Checked cuts

Each cut is 30 fps, yuv420p. Audio is mono at 48 kHz. Each MP4 contains 1,380 frames with its movie header before media data for progressive playback.

| File           | Dimensions  | Duration | Video and audio       |     Bytes |
| -------------- | ----------- | -------- | --------------------- | --------: |
| landscape.mp4  | 1920 × 1080 | 46.000 s | H.264 High and AAC LC | 7,302,567 |
| portrait.mp4   | 1080 × 1920 | 46.000 s | H.264 High and AAC LC | 8,001,053 |
| landscape.webm | 1280 × 720  | 46.008 s | VP9 and Opus          | 3,498,551 |
| portrait.webm  | 720 × 1280  | 46.008 s | VP9 and Opus          | 3,718,521 |

The MP4s measured −21.6 LUFS integrated and the WebMs −21.5 LUFS. All four peaked at −2.3 dBTP. The intentional pause before the final reveal measured 0.65 seconds below −55 dB. The Opus files also cross this threshold for the last 0.26 seconds of the fade.

The first storyboard review caught the crease covering part of the portrait history and the last answer appearing before the turn. The final cuts leave a gap beneath all six markers, show the two prints rotating together and withhold the answer until the numbers land. Both remuxed MP4s were checked at 28 points each, including the opening, toss, wicket, switch, chase, last reveal, score and ending.

`node tools/tutorial/verify.mjs --play` passed in headless Google Chrome 159.0.8154.58. Each MP4 ran from start to finish once muted and once with audio enabled. All four plays reached 46.000 seconds and reported 1,380 total video frames without a media error. This checks browser decoding. Physical speaker output and phone hardware were not tested.
