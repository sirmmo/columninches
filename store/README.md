# Store art

What Column Inches' store pages use. None of it is part of the game's builds (`tools/wavedash.sh`
and `tools/itch.sh` leave `store/` out).

| File | Size | For |
|---|---|---|
| `cover.png` | 1920 × 1080 (16:9) | Wavedash cover art. Its only words are the title, the masthead of a front page coming off the press, beside the opinion map and ink; it fills the frame. |
| `itch-cover.png` | 630 × 500 | itch.io cover image: the same scene recomposed. |
| `preview.webm` | 1280 × 720, 21 s, VP8, no sound | Wavedash's preview video (it keeps the first 10 seconds: the title, a page dragged together, a slant chosen, the edition printed on election night). Then the morning after with the election, the opinion map the next day and the achievements list. |
| `screenshot-1-newsroom.png` | 1920 × 1080 | The newsroom: the reporter back from Kessick with an exclusive, which leads the page, and the map of Ardesca. |
| `screenshot-2-region.png` | 1920 × 1080 | A region's page: who lives there, how they lean and feel, the papers sold there and what they led with. |
| `screenshot-3-slant.png` | 1920 × 1080 | Choosing how a story is told: each slant's stamp and compass. |
| `screenshot-4-election.png` | 1920 × 1080 | The morning after an election: the figures, the lines, the result. |
| `screenshot-5-rivals.png` | 1920 × 1080 | Playing together: the other papers' front pages the morning after, each in its own masthead. |
| `screenshot-6-ending.png` | 1920 × 1080 | The final edition: the ending and where the reader groups went. |

How they are made (the game served at http://127.0.0.1:8840/, Playwright in Docker):

- The covers are HTML compositions (`art/store/cover.html`, `itch-cover.html`, with
  `art/store/scene.js` and `art.css`) in the game's palette and fonts, rendered by
  `node tools/render-art.mjs http://127.0.0.1:8840/ store`.
- The video and the screenshots are scripted plays of the real game:
  `node tools/store/prep.mjs` plays to the morning of the first election and keeps the browser's
  state, then `node tools/store/video.mjs` records `preview.webm` (Playwright's video, with a drawn
  pointer) and `node tools/store/stills.mjs` takes the screenshots (1280 × 720 at 1.5×): it sends
  the reporter, opens the region's page, plays to the end, then plays two days together on one
  device for the other papers.

The achievement icons are in `icons/achievements/` (part of the game), drawn in
`art/achievements/icons.mjs`.
