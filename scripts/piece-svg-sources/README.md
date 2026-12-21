# Piece set sources

Our copies of the piece drawings the app ships, one folder per set, twelve SVGs each (`wK.svg` …
`bP.svg`). Nothing links to an outside copy at build or run time.

These are ours to edit: when a drawing needs a real fix (a path, a missing detail), change the SVG
here and note it under "Changes" below. Fixes that apply to every set — fitting, sizes, the shared
palette, baked-in shadows — happen when the sets are packed, so the drawings can stay close to
their originals.

After changing a drawing or adding a set, run:

```sh
node scripts/measure-piece-fit.mjs && pnpm generate:piece-css
```

`fit.json` is written by `measure-piece-fit.mjs`: one square viewBox per drawing for each piece
size mode.

## Authors, licences and changes

In [PIECES.md](../../apps/desktop/resources/credits/PIECES.md), with the licence texts the sets
need in [licenses/](../../apps/desktop/resources/credits/licenses/) beside it (the GPL-3.0 text is
the root [LICENSE](../../LICENSE)); the `credits` folder ships inside every packaged build
(`extraResources` in `apps/desktop/package.json`). A new set under a licence not there needs its
text added to `licenses/`.

## Drafts not packed yet

`ashwamat/` and `kankad/` are our own sets for Ashwamat, still being drawn (notes in
[design/pieces.md](../../design/pieces.md)). They are measured into `fit.json` but not in `THEMES`,
so the app doesn't pack or list them until they are finished. Copyright Ayush Porwal, CC BY-NC 4.0
(see [design/LICENSE.md](../../design/LICENSE.md)).
