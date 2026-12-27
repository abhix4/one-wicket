# Four to win

From the workspace root run `node tools/tutorial/render.mjs`. This requires the existing pnpm workspace, Node 24, Playwright Chromium, FFmpeg with libx264, libvpx-vp9, AAC and Opus, and ffprobe. Allow several minutes. No running game server or external assets are needed.

The command runs the fixture tests first. It then bundles a private Vite entry in memory and streams 1,380 fixed-step frames per cut from Chromium to FFmpeg. Output replaces only the two MP4s, two WebMs and two WebP posters in `apps/web/public/tutorial/`. English captions and the transcript are maintained beside them in `en.vtt` and `transcript.txt`. Update both if the timeline changes.

- `fixture.ts` starts with the engine’s Quick play format and checks that it still means one match with one over per innings. It plays the toss, first innings and chase through the real engine. Script pairs use batter then bowler. The engine always uses you then Mira. The challenge only needs the five completed chase deliveries and a target. Its sixth delivery is independent of the film.
- `film.mjs` lays out portrait and landscape independently. It uses the game’s SVG ball prints, projected with the game’s flight angles, the React stumps and mascot components, and the bundled Outfit font. During the opening rewind, the Match setup insert highlights Single and one over from the fixture. It runs from 2.16 to 4.33 seconds, leaving the first delivery at 8 seconds.
- `cues.mjs` schedules the game’s effects on an offline audio clock. The synthetic crowd rises with the chase and drops out just before the last flip. The text carries the narration. No music, recording downloads or external voice service are used.
- `node tools/tutorial/render.mjs --proof` exports stills, posters and 48 kHz signed 16-bit mono PCM to a fresh temporary folder. `--remix` replaces only the audio in the four existing videos while preserving their encoded frames.
- `node tools/tutorial/verify.mjs` probes all four files, decodes the streams, checks for black frames, clipping and misplaced silence, and writes a contact sheet for each export to a temporary folder. Add `--play` for caption checks and two uninterrupted playback passes in locally installed Google Chrome, switching which cut is muted. The in-app controls are covered separately by `tests/tutorial.spec.ts`.

## Checked cuts

Each cut is 30 fps, yuv420p. Audio is mono at 48 kHz. Each MP4 contains 1,380 frames with its movie header before media data for progressive playback.

| File           | Dimensions  | Duration | Video and audio       |     Bytes |
| -------------- | ----------- | -------- | --------------------- | --------: |
| landscape.mp4  | 1920 × 1080 | 46.000 s | H.264 High and AAC LC | 7,597,384 |
| portrait.mp4   | 1080 × 1920 | 46.000 s | H.264 High and AAC LC | 8,045,920 |
| landscape.webm | 1280 × 720  | 46.008 s | VP9 and Opus          | 3,617,414 |
| portrait.webm  | 720 × 1280  | 46.008 s | VP9 and Opus          | 3,809,385 |

The MP4s measured −21.6 LUFS integrated with a peak of −2.1 dBTP. The WebMs measured −21.5 LUFS with a peak of −2.3 dBTP. The intentional pause before the final reveal measured 0.65 seconds below −55 dB. The Opus files also cross this threshold for the last 0.26 seconds of the fade. These measurements describe the checked files. Small differences in Web Audio sample rounding and encoding can change the exact bytes on subsequent exports.

The posters show 10 chasing 14 with one delivery left. Rebuilding after the SVGs moved into the app’s assets directory produced identical posters and all 86 identical proof frames.

Frame review of the new rewind caught the rising balls briefly covering the players’ names. A lower arc keeps both names legible through the toss. Mira’s hidden picks now roll in from the side of the pitch below her label. Final review covered 32 frames per encoded file, from Match setup through the toss, locks, wicket, change of ends, chase, decisive flip, final score and ending.

`node tools/tutorial/verify.mjs --play` passed in headless Google Chrome 159.0.8154.58. Each MP4 ran from start to finish once muted and once with audio enabled. All four plays reached 46.000 seconds and reported 1,380 total video frames without a media error. This checks browser decoding. Physical speaker output and phone hardware were not tested.
