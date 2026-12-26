# One Wicket artwork

The lobby and pitch use flat colors with ink outlines and short offset shadows.

- [The interface palette](../apps/web/src/styles.css) sets the deep teal field, cream lettering and gold, mint and lilac buttons.
- [The ball palette](../apps/web/src/scenes/design.ts) pairs a face and edge color with each number. [The shader](../apps/web/src/scenes/ball.frag) keeps the print on the sphere as it rolls. Run the [artwork export steps](../README.md#regenerating-artwork) to refresh the lossless WebP stills.
- The [stadium](../apps/web/src/components/Stadium.tsx) shows the ground from the field. The stands stretch to the screen width while the floodlights keep their proportions. On wide screens a [cricket bat](../apps/web/src/components/CricketBat.tsx) sits behind the balls. The [scene styles](../apps/web/src/scenes/field.css) position the artwork and touch targets together.
- The [bat icon](../apps/web/src/assets/bat.svg), [trophy](../apps/web/src/assets/trophy.svg), [logo](../apps/web/public/ball.svg) and [stumps on the pitch](../apps/web/src/features/practice/Pitch.tsx) use simple SVG paths.

## Mascots

![Skipper, Batsy, Cherry and Goldie above the practice opponents Chotu, Sunny and Blaze](screenshots/mascots.png)

[Blooby](https://github.com/divyanshu-patil/blooby) inspired the rounded silhouettes, expressive eyes and playful movement. One Wicket draws its own [SVG characters](../apps/web/src/assets/mascots.tsx) and [animates them with CSS](../apps/web/src/assets/mascots.css). The [profile picker](screenshots/mascot-picker.png) lets guests preview a character before saving.

| Guest avatar | Character | Profile ID |
| --- | --- | --- |
| Skipper | Mint captain with a star on the cap | `player` |
| Batsy | Purple bat with a headband | `bat` |
| Cherry | Stitched red cricket ball | `ball` |
| Goldie | Gold cup with a bow tie | `cup` |

Practice opponents have different silhouettes. Chotu is a robot, Sunny is a winking sun and Blaze is a flame. During a match the opponent reacts to locked picks, boundaries, wickets and wins. Reduced motion keeps the expressions and disables movement.

## Earlier illustrations

The original WebP portraits and equipment below remain in the workspace for reference. The game now uses the SVGs linked above.

The four illustrations in `apps/web/src/assets/{trophy,bat,friends,guest}.webp` come from a single transparent sprite sheet made with the built-in imagegen tool. They are split and packed as WebP for browser delivery. The wordmark, logo, field, and three-dimensional cricket balls are separate, code-based artwork.

### Generation prompt

Use case: stylized-concept. A square 2x2 sprite atlas, 4 separate original individual icon illustrations for an Indian hand cricket game, transparent background. Nothing behind the icons. Each of the FOUR icons fills 75 percent of its own square quadrant, with wide transparent margins between and around icons, never touching. They will be used at very small size. Very polished premium tactile 3D cartoon game art, chunky silhouettes, gorgeous saturated natural colors, soft dimensional shading, clean sculpted forms and charming retro sports illustration proportions. Lighting from upper left. No white outlines, no sticker borders, no text, no frames.
Top left quadrant: a single magnificent shiny golden trophy cup with curved handles, an embossed gold star on front, a dark brown short pedestal, slightly tilted left, two tiny golden glints.
Top right quadrant: a pale honey wooden CRICKET BAT with teal green wrapped handle, diagonal from lower left to upper right, against one bright red leather cricket ball with white stitching at lower right, in front. Wide flat blade.
Bottom left quadrant: a duo of TWO friendly smiling young adult Indian cricketers, two round stylized busts shoulder to shoulder, facing viewer. One wears blue cricket cap and blue shirt and other wears red cricket cap and red shirt, brown skin dark hair. Cute simple faces, round brown eyes. 
Bottom right quadrant: single front facing cute smiling young adult Indian male cricketer avatar bust in a dark forest green cricket cap and matching green jersey with yellow trim. Brown skin, charming big smile, black hair. No background. 
Consistent icon size and style, crisp at small scale. Transparent PNG.

### Practice opponents

The built-in imagegen tool produced the three portraits in `apps/web/src/assets/{easy,medium,hard}.webp`. They were split from one transparent sheet with the following prompt.

Use case: stylized-concept. One wide horizontal 3:1 sprite sheet with three separate avatar icons arranged in one evenly spaced row. Each icon is centered in its own third of the image. Transparent PNG, no background. Three matching collectible robot cricket player busts for an Indian cricket game, in extremely polished tactile 3D stylized game illustration. Cute small off-white enamel round robot players with chunky dark teal glass face screens, bright cyan pair of small eyes and a little wide curved smile, circular padded ears on both sides. Big friendly heads, tiny bit of shoulders. Clear graphic silhouettes, toy-like, clean strong color contrast, detailed little seams and gold accents. Studio lighting upper left. Front view. Left avatar is a cheerful beginner bot in a grass-green cricket cap and green collared shirt. Middle avatar is a confident bot in a golden yellow sports cap and yellow jersey. Right avatar is a determined pro bot wearing a bright red rounded cricket batting helmet with an open metal face guard below its eyes, red and navy shirt. Each icon fills 80% of its own square, equal visual weight and scale. Nice clear transparent gaps between the three figures, nothing touching. No lettering, no numbers, no labels, no logos, no frames or background shapes, no hands, no bat, no ball, no floating items. Each must read well at very small mobile sizes.
