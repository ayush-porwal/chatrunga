# Ashwamat Format

The one data structure for an annotated game: everything the move tree can show, in a versioned JSON document. Games, repertoire chapters, imports and exports all read and write it. PGN stays the exchange format; this is what the app keeps.

Status: draft, 2026-12-20. Nothing implements version 1 yet.

## Today

- A game's tree is `MoveNode[]` (`packages/shared/src/types/chess.ts:39`), stored as JSON in `games.move_tree_json` next to a PGN copy. Repertoire chapters use the same type in `repertoire_chapters.tree_json`.
- It has no format name or version. The only versioned document is the repertoire backup (`chaturanga-repertoire-backup`, version 1).
- Nodes are checked only on load (`isConsistentTree`); `games:save` casts `moveTree` without validating it (`apps/desktop/src/main/ipc/validate.ts:400`).
- What the notation design needs and `MoveNode` cannot hold:
  - more than one comment on a move, and who wrote each (you, the coach, an imported game);
  - the comment before the first move (dropped on import);
  - coach notes on variations (coach commentary is keyed by ply, so main line only);
  - pinned boards, who pinned them and which move they show;
  - who drew an arrow or circle;
  - games played before (a variation that cites a game);
  - PGN tags and `[%…]` commands the app does not know (dropped, or left inside the comment text).

## Version 1

The tree stays flat: nodes in an array, linked by id, `children[0]` the main line and the rest variations in order. That is what `MoveNode[]` already does, so today's trees convert without changing shape.

```ts
type AshwamatGame = {
  format: "ashwamat-game";
  version: 1;
  /** Every PGN tag, known or not, in the order read. */
  tags: [name: string, value: string][];
  /** The first node: no move, the start position, comments before the first move. */
  rootId: string;
  nodes: Node[];
};

type Node = {
  id: string;
  parentId: string | null;
  /** null only on the root. */
  move: { san: string; uci: string } | null;
  ply: number;
  /** Position after the move (the start position on the root). */
  fen: string;
  children: string[];
  nags: number[];
  comments: Comment[];
  marks: Mark[];
  clock?: Clock;
  /** A board shown in the notation at this move. */
  board?: PinnedBoard;
  /** On a variation's first node: who added the line (drawn in the coach's colour when "coach"). */
  addedBy?: Author;
  /** On a variation's first node: the game this line comes from. */
  source?: GameRef;
  /** `[%…]` commands this format does not model, written back unchanged. */
  extra?: string[];
};

type Author = "you" | "coach" | "import";

type Comment = {
  id: string;
  by: Author;
  text: string;
  /** Before the move (PGN comment ahead of it) or after it (the default). */
  place?: "before" | "after";
  createdAt?: number;
};

type Mark =
  | { kind: "arrow"; from: Square; to: Square; color: MarkColor; by: Author }
  | { kind: "circle"; square: Square; color: MarkColor; by: Author };

type MarkColor = "green" | "red" | "yellow" | "blue";

type Clock = {
  /** Time left after the move, ms. */
  left?: number;
  /** Time spent on the move, ms. */
  spent?: number;
  /** Epoch ms the move was played, for a live clock. */
  playedAt?: number;
};

type PinnedBoard = {
  by: Author;
  /** The node the board shows; defaults to this node. Must be on this node's line. */
  showing?: string;
  flipped?: boolean;
};

type GameRef = {
  /** "played-before" draws the line as "Played before:" with the game below. */
  role: "played-before" | "reference";
  from: "your-databases" | "masters" | "coach";
  /** Opens the game; missing when the game is not in any database here. */
  gameId?: string;
  white: string;
  black: string;
  event?: string;
  year?: number;
  result: "1-0" | "0-1" | "1/2-1/2" | "*";
};
```

### Rules a valid document keeps

- Ids are unique; every `parentId` and child exists; the root is the only node without a parent and without a move.
- `ply` is the parent's plus one; `fen` is the parent's position after `uci`; `san` matches it.
- A node is listed in exactly one parent's `children`.
- `board.showing` is this node or a later node on the same line.
- `addedBy` and `source` only on a variation's first node (`children[1…]` of its parent).
- Authorship is for styling and filtering comments only. Hiding coach notes hides `Comment`s with `by: "coach"`; it never hides nodes, marks or boards, whoever added them.
- Text never holds `[%…]` commands; they live in `marks`, `clock`, `board` or `extra`.

### Not in the format

- Engine analysis and game reviews: separate records keyed by node id, with ply and FEN to re-attach after an edit (as `MoveReview` does now).
- View state: which variations are folded, the selected move, notation letters or figurines, the clock/eval/coach toggles.
- Repertoire training data: stays keyed by position (`position_key`).

## PGN

Reading keeps everything; writing a document read from PGN gives the same moves, comments and tags back.

| Ashwamat                     | PGN                                                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------------------- |
| `tags`                       | tag pairs, unknown ones kept                                                                       |
| comment `by: "you"`          | `{ text }`                                                                                         |
| comment `by: "coach"`        | `{ [%by coach] text }`                                                                             |
| comment `by: "import"`       | `{ text }` read from a file                                                                        |
| root comments                | the comment before the first move                                                                  |
| `nags`                       | `$n`                                                                                               |
| arrows / circles             | `[%cal Gc6d8]`, `[%csl Re4]`; `[%by coach]` before marks the coach drew                            |
| `clock.left` / `clock.spent` | `[%clk 1:23:45]` / `[%emt 0:00:12]`                                                                |
| `board`                      | `[%diagram]`, `[%diagram coach]`, `[%diagram coach d5]` when it shows a later move                 |
| `addedBy: "coach"`           | `{ [%by coach] }` on the variation's first move                                                    |
| `source`                     | `{ [%source played-before "Rao" "Mehta" "Pune Open" 2019 1/2-1/2] }` on the variation's first move |
| `extra`                      | written back as read                                                                               |

`[%by]`, `[%diagram]` and `[%source]` are ours; other programs show them as text or skip them. A plain PGN export (for sites and other apps) can leave them out and turn coach comments into `{ Coach: text }`.

## Where it is used

- `games.move_tree_json` and `repertoire_chapters.tree_json` hold an `AshwamatGame` (with `format` and `version`).
- A zod schema in `packages/shared/src/schemas/ashwamat-game.ts` checks every document that crosses IPC and every one read from disk; `games:save` stops casting.
- A file export, `.ashwamat.json`, for a lossless copy of one game.
- Migration: version 1 is read from today's `MoveNode[]` in one pass:
  - `comment` → one comment `by: "you"`;
  - coach commentary by ply → a coach comment on the main-line node;
  - `arrows` / `highlights` → `marks` `by: "you"`;
  - `clockAfter` → `clock.left`.

## Coach output

The coach never writes a whole document. It returns a small, strictly typed list of edits, generated from the same zod schema as the format and sent as the model's structured output, so the response always has the right shape:

```ts
type CoachEdit =
  | { op: "comment"; at: string; text: string }
  | { op: "variation"; at: string; sans: string[]; comment?: string }
  | { op: "marks"; at: string; marks: { from: Square; to?: Square; color: MarkColor }[] }
  | { op: "pin"; at: string; showingPly?: number }
  | { op: "nag"; at: string; nag: number };
```

- `at` is a node id from the tree sent to the coach.
- The app adds what the model must not decide: ids, FENs, plies, `by: "coach"`.
- A schema only guarantees the shape, so the app still checks the chess with chessops before applying anything: legal SAN from `at`, real node ids, squares on the board.
- An edit that fails a check is dropped, and the reason is logged; the rest still apply.

## Open

- Whether repertoire node metadata moves into the node or stays beside it.
- Whether imported comments should say who wrote them (an annotator tag per comment, not per game).
- Several games in one document, for a database export: a list of documents, or a separate `ashwamat-database` format.
