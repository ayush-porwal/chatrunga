# Downloadable game databases

How the game databases the app offers for download are published. The app side reads only the
catalogue described here (`packages/shared/src/schemas/database-catalog.ts`).

## Design

- Every database, and the catalogue that lists them, is an asset of **one** GitHub release in
  `ayush-porwal/chatrunga`: tag `databases`, a **pre-release that is never "latest"**. Databases
  are never attached to app releases.
- The URLs never change:
  - catalogue: `https://github.com/ayush-porwal/chatrunga/releases/download/databases/catalog.json`
  - database: `https://github.com/ayush-porwal/chatrunga/releases/download/databases/<id>.pgn.zst`
- Republishing a database replaces its asset in place (`gh release upload … --clobber`) and bumps
  its catalogue entry (`version`, `updatedAt`, `sizeBytes`, `sha256`, counts).
- Each database is a filtered, normalised PGN compressed with plain `zstd -19` (no `--long`: the
  app decompresses with Node's zstd, whose default window limit a long-mode frame would exceed).
- The `databases` workflow (`.github/workflows/databases.yml`) does all the building and
  publishing. It runs `scripts/databases/build-database.mjs` (streaming PGN filter and stats) and
  `scripts/databases/update-catalog.mjs` (writes one entry into `catalog.json`, checked against the
  app's schema rules first). Runs never overlap, so two publishes can't race the catalogue.
- GitHub limits each release asset to 2 GiB, so a staging upload and a published database must
  each stay under that.

**Why the app updater never picks this release up:** electron-updater asks for
`/releases/latest`, which never returns a pre-release (and this one is also marked not latest);
prerelease (nightly) builds look through the release list but skip any tag that isn't a version,
and `databases` isn't one.

## Lichess Broadcasts: nothing to publish

The Databases page also offers **Lichess Broadcasts**, which the app downloads straight from
Lichess (`https://database.lichess.org/broadcast/list.txt`, one `lichess_db_broadcast_YYYY-MM.pgn.zst`
per month, checked against Lichess's `sha256sums.txt`), with every game as Lichess publishes it.
An update fetches only the months not installed yet. Nothing about it goes through this release
or the workflow. Another source like it is one more entry in `MONTHLY_SOURCES`
(`apps/desktop/src/main/game-databases/sources.ts`).

## How the app stores a database

Each installed database is its own SQLite file (`userData/game-databases/<id>.sqlite`): the games'
headers and main-line moves (comments and variations dropped), the player names, and an opening
index of the first 30 plies of every finished game, which the AI commentary's opening statistics
read. Expect roughly 1 KB on disk per game (about 1.3 GB for the full broadcast set).

## One-time setup

```sh
gh release create databases --repo ayush-porwal/chatrunga --prerelease --latest=false \
  --title "Databases" \
  --notes "Downloadable game databases for Chaturanga and their catalogue (catalog.json). Not an app release: see docs/databases.md."
```

(The workflow creates the release the same way if it is missing, but the staging upload below needs
it to exist first.)

## Publishing a database

1. **Download the source by hand** (accepting its licence), e.g. from Lumbra's Gigabase.
2. **Upload it as a staging asset.** `gh` names an asset after the file, so copy it to a name
   starting with `staging-` first (the workflow refuses any other name, so it can never delete a
   published asset). Accepted kinds: `.7z`, `.zip`, `.pgn.zst`, `.pgn.bz2`, `.pgn.gz`, `.pgn`; an
   archive's `.pgn` files are read in sorted order, one after another.
   ```sh
   cp ~/Downloads/source.7z /tmp/staging-source.7z
   gh release upload databases /tmp/staging-source.7z --repo ayush-porwal/chatrunga
   ```
3. **Run the workflow** (Actions → databases → Run workflow, or `gh workflow run`, below). The
   workflow must be on `main`. Inputs:

   | Input           | Meaning                                                                |
   | --------------- | ---------------------------------------------------------------------- |
   | `id`            | Asset name before `.pgn.zst`: lowercase letters, digits, dashes (1–64) |
   | `name`          | Name shown in the app (≤ 80 characters)                                |
   | `description`   | Optional; one or two sentences (≤ 400)                                 |
   | `kind`          | `games` (default) or `puzzles`                                         |
   | `staging_asset` | The uploaded `staging-…` file name                                     |
   | `min_elo`       | Keep games where both players are rated at least this; `0` keeps all   |
   | `version`       | This build's version, e.g. `2026.11`                                   |
   | `source_name`   | Where the games come from                                              |
   | `source_url`    | The source's https link                                                |
   | `licence`       | Licence name                                                           |
   | `licence_url`   | The licence's https link                                               |
   | `attribution`   | Credit line shown with the database's games and statistics (≤ 300)     |

   The run streams the source (decompress → filter → `zstd -19`, never expanded on disk), fails if
   no game passed the filter, writes the catalogue entry, uploads `<id>.pgn.zst` and then
   `catalog.json`, and deletes the staging asset.

4. **Check the run summary**: games, players, sizes and sha256. A run that fails before its
   Publish step leaves the release as it was (staging asset included): fix the input and run it
   again.

### The first database: Lumbra's Gigabase · Elite 2400+

```sh
cp ~/Downloads/lumbras-gigabase-otb-trusted-identity.7z /tmp/staging-lumbras.7z
gh release upload databases /tmp/staging-lumbras.7z --repo ayush-porwal/chatrunga

gh workflow run databases.yml --repo ayush-porwal/chatrunga \
  -f id=lumbras-elite-2400 \
  -f name="Lumbra's Gigabase · Elite 2400+" \
  -f description="Over-the-board games from Lumbra's Gigabase where both players are rated 2400 or more." \
  -f kind=games \
  -f staging_asset=staging-lumbras.7z \
  -f min_elo=2400 \
  -f version=2026.11 \
  -f source_name="Lumbra's Gigabase" \
  -f source_url=https://lumbrasgigabase.com \
  -f licence="CC BY-NC 4.0" \
  -f licence_url=https://creativecommons.org/licenses/by-nc/4.0/ \
  -f attribution="Games from Lumbra's Gigabase (lumbrasgigabase.com), CC BY-NC 4.0, filtered to both players rated 2400+"

gh run watch --repo ayush-porwal/chatrunga   # pick the databases run
```

## Updating a database

Same as publishing, with the **same `id`** and a new `version` (e.g. `2026.12`) and the new source
as a staging asset. The asset is replaced in place and the entry keeps its place in the catalogue;
installed copies see the new version and offer the update.

## Adding another database

Publish with a **new `id`**: its entry is appended to the catalogue, the others are untouched.

## Removing a database

Remove its entry first (so the catalogue never lists a missing asset), then delete the asset:

```sh
mkdir -p /tmp/databases && cd /tmp/databases
gh release download databases --repo ayush-porwal/chatrunga --pattern catalog.json --clobber
jq --arg id OLD-ID '.databases |= map(select(.id != $id))' catalog.json > catalog.next.json
mv catalog.next.json catalog.json
gh release upload databases catalog.json --repo ayush-porwal/chatrunga --clobber
gh release delete-asset databases OLD-ID.pgn.zst --repo ayush-porwal/chatrunga --yes
```

## How the app checks a download

The app downloads the catalogue, then the asset an entry names, and checks it against the entry's
`sizeBytes` and `sha256` before installing; a mismatch is reported and can be retried.

While a publish uploads, there is a short window (seconds to minutes, depending on size) when the
new asset is in place but the catalogue still holds the old entry, or, during the `--clobber`
upload itself, when the asset is briefly missing. A download in that window fails its check (or
can't start); the user retries once the run finishes. That is accepted rather than worked around.
