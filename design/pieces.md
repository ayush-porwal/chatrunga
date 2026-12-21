# Ashwamat piece set

Draft 14, 2026-12-20. The logo's line engraving applied to Staunty's shapes.

- **Theme:** the piece is drawn only with horizontal lines, like the logo knight. No outline, no fill. One bar per row, edge to edge across the silhouette. A row splits only to leave a space and then continues: at a real opening in the shape (rook battlements, the bishop's cut) and at the knight's eye and nostril, which come from Staunty's dark accent shapes, grown by 0.4 units. Openings narrower than 6% of the piece's width are closed. Close-up: [prototypes/pieces/knight.html](prototypes/pieces/knight.html).
- **Shapes:** Staunty's (sadsnake1), unchanged. **Licence:** Staunty is CC BY-NC-SA 4.0, so this set is a derivative under the same licence: non-commercial, share-alike, credit sadsnake1. It can't ship in a paid Ashwamat without the author's permission. Local only until that's settled.
- **Lines:** 44 per square in Ladder size (king 35, pawn 31), so every piece has the same line spacing on the board. The first and last lines touch the piece's top and bottom. Staunty's inner lines don't break the bars.
- **Fit to Staunty:** checked by overlay and pixel diff at 500 px (`scratchpad/gen/diff.mjs`): bounding boxes within 1 px, line ends within 0.5–1.6 px on average. Preview: [prototypes/pieces/overlay.html](prototypes/pieces/overlay.html).
- **Weight:** thin lines, small gaps. Thickness = pitch × (0.74 + 0.2 × shade²), shade = (x − 0.2) × 1.1 + 0.35 × y across the piece's box, so the gap between lines is 26% of the pitch on the lit left and 6% on the right.
- **Colour:** black pieces are ink `#1b1a19` lines on nothing: the square shows through the gaps. White pieces are the same lines in paper `#f4efe2` on an ink ground, the way the logo is light lines on a dark ground: the gaps are dark instead of showing the square. Both colours have a 0.5-unit ink outline round the silhouette (about 0.4 px on an 88 px square): the silhouette is stroked and its inside masked away, so the outline never runs between lines. Without it, white goes faint and blotchy on light squares at board size; 0.2 almost disappears; 0.35 and 0.6 were also tried. Compared in [prototypes/pieces/outline.html](prototypes/pieces/outline.html). Without the ground, paper lines dissolve into light squares. Remove the colours and the white lines are identical to the black ones. On the board, black uses white's frame (`SHARED_FRAME` in `scripts/measure-piece-fit.mjs`), so a pair's lines land on the same pixels; otherwise white's ground, which reaches a little above and below the lines, would make black scale slightly larger. Compared in [prototypes/pieces/white.html](prototypes/pieces/white.html); the indigo trial is in [prototypes/pieces/indigo.html](prototypes/pieces/indigo.html).
- **Generator:** `scratchpad/gen/engrave-staunty.mjs` (rasterises Staunty at 1000 px, reads the light-fill mask, writes raw, ladder and uniform). Preview: [prototypes/pieces/lines.html](prototypes/pieces/lines.html), [prototypes/pieces/lines-close.html](prototypes/pieces/lines-close.html).

## Kankad (halftone set), draft 7, 2026-12-20

- **Name:** Kankad. Source files in `scripts/piece-svg-sources/kankad/`, listed in `THEMES`.
- **Reference drawing:** our own Glass-style drawings are the exact reference (`prototypes/pieces/kankad/plain/`). Glass itself (chess.com, no licence) is not traced. Bishop's foot: curled leaf flaps whose tips flick up at the sides and whose undersides arch down to meet the floor at the centre (our own drawing of the idea; options compared in [bishop.html](prototypes/pieces/bishop.html)). White: cream `#f4efe2`; black: grey `#57534d`; 2.6 ink outline per part; smile lines and cross 1.5 wide (the bishop's cross 2.4), ink on white and paper on black.
- **Halftone:** a dot screen is laid over each part's fill and nothing else; the fills, outlines and lines are the reference drawing unchanged. Dots sit 1.8 px apart (on an 80 px square) on a 45° grid. Size follows the light from the upper left: no dots in the lit half, then radius 0.10 → 0.56 of the spacing from shade 0.45 to full shadow. Past half the spacing a dot is cut by its cell (92% of the spacing), so the deepest shadow dots become rounded squares; every dot is cut at its part's edge. Each part's fill covers the dots of the parts behind it. Dot colour: tan `#a8916d` on white, ink `#1b1a19` on black. The spacing is set from each piece's fitted size, so dots match across pieces.
- **Rules, checked by pixel** (`scratchpad/gen/verify-kankad.mjs`, at 80 and 400 px, ladder, uniform and raw):
  - With the colour removed, white and black are identical: 0 pixels differ.
  - Remove the dots and every piece is the reference drawing, strokes included: 0 pixels differ.
- **Weight:** about 143 KB gzipped for the twelve sources, against about 36 KB for Ashwamat. Check the packed CSS before shipping.
- **Generator:** `scratchpad/gen/pieces3.py <knight D> <out> fine`.
- **Superseded:** the drawing through the site hero's fixed dot mask (draft 4–5; [screen.html](prototypes/pieces/screen.html), [screen-size.html](prototypes/pieces/screen-size.html)); fine dots with opposite rules for white and black (draft 6; [fine.html](prototypes/pieces/fine.html), [fine-zoom.html](prototypes/pieces/fine-zoom.html)). Dot colour trials: [cream.html](prototypes/pieces/cream.html).

## Superseded: drafts 1–5 (own shapes)

- Preview: [prototypes/pieces/index.html](prototypes/pieces/index.html) (set, close-ups, boards, Ladder/Uniform switch) and [prototypes/pieces/closeup.html](prototypes/pieces/closeup.html) (360 px), [prototypes/pieces/staunty.html](prototypes/pieces/staunty.html) (beside Staunty).
- In the app's piece lab (`pnpm devtools:pieces`) as `ashwamat`: drawings in `scripts/piece-svg-sources/ashwamat/`, fitted by `scripts/measure-piece-fit.mjs` like every other set. Not packed into the app yet (`pnpm generate:piece-css`), and not in the settings list.
- Generator: `scratchpad/gen/pieces2.py` for now; move it into `scripts/` when the set is approved.

## Spec

- **Drawing box:** 100 × 100 view box. Every piece is drawn **80 units tall** standing on y = 91, centred on x = 50, so hatching has the same pitch on every piece. The app's fit sets the size on the board:
  - **Ladder:** king 80% of the square, queen 78, rook 76, bishop 74, knight 74, pawn 70.
  - **Uniform:** every piece 80%.
  - Bottom at 9% above the square's floor; no piece wider than 90%.
- **Shapes (after Staunty):** short "bust" pieces on one shared rounded plinth, no tall stems. King: a body that flares to a lip, a low dome, a small cross. Queen: a cup opening into a five-point crown with balls. Rook: a slightly tapered tower, a lip, three merlons. Bishop: a mitre straight on the plinth, a ball, a cut. Pawn: a smaller plinth, a collar, a ball. The knight is the Ashwamat logo knight, never redrawn.
- **Proportions:** width ÷ height matches Staunty, so pieces sit evenly in a row: king 0.76, queen 0.84, rook 0.78, bishop 0.72, knight 0.84, pawn 0.80. Measured, not guessed (`scratchpad/gen/bbox.mjs`).
- **Outline:** one ink `#1b1a19` line, 2.6 units, drawn on top of fill and shading so every edge is crisp (Cburnett's approach). Parts are painted in order (body, then head, ball, cross), each with its own outline.
- **Shading (the same rule on every piece):** straight horizontal lines, 2.8 units apart, light from the left. The lit side is clean; lines grow in only on the shaded side, like Staunty's shadow.
  - White pieces: paper `#f4efe2` fill; ink lines, thickness `1.7 × smoothstep(−0.15, 0.75, u)`, where u runs −1 to 1 across each line's span.
  - Black pieces: ink fill; paper lines on the lit side, `1.3 × smoothstep(0.2, 0.9, −u)`.
  - Knight: the same, but u comes from one shade across the whole knight (the logo's pattern engraving), so the head stays clean.
- **Details:** collar rings 1.6 ink on white, 1.2 paper at 50% on black. The bishop's cut is a 3.0 stroke, full paper on black.
- **Small boards:** a plain variant (fill, outline, details; no hatching) exists in the prototype for squares under 32 px. The app has no switch for it yet.
- **Files:** `wK.svg … bP.svg`.
