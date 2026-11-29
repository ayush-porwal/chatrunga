#!/usr/bin/env node
// Writes one database's entry into the downloadable databases' catalogue (catalog.json, an asset of
// the `databases` release; docs/databases.md). The entry with the same id is replaced where it
// stands, or the entry is appended; every other entry is kept as it is, in order. A missing or
// empty catalogue starts a new one.
//
//   node scripts/databases/update-catalog.mjs --catalog catalog.json [--output catalog.json] \
//     [--stats stats.json] --id lumbras-elite-2400 --name "…" --version 2026.11 \
//     --size-bytes N --sha256 HEX --source-name "…" --source-url https://… \
//     --licence "…" --licence-url https://… --attribution "…" [--kind games] [--description "…"] \
//     [--updated-at YYYY-MM-DD] [--games N] [--players N] [--uncompressed-bytes N]
//
// `--stats` reads games, players and uncompressedBytes from build-database.mjs's stats file (a
// flag given as well wins). The entry is checked against the rules of the app's catalogue schema
// (packages/shared/src/schemas/database-catalog.ts) before anything is written, so the workflow
// never publishes an entry the app would skip.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const SCHEMA_VERSION = 1;
const MAX_DATABASES = 200;
const FORMAT = "pgn.zst";
const ID = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const ASSET = /^[a-z0-9][a-z0-9.-]{0,120}$/;
const UPDATED_AT = /^\d{4}-\d{2}-\d{2}(?:T[\d:.]+(?:Z|[+-]\d{2}:\d{2}))?$/;
const SHA256 = /^[0-9a-f]{64}$/;
const GIB = 1024 ** 3;

const isText = (value, min, max) =>
  typeof value === "string" && value.trim().length >= min && value.trim().length <= max;

const isInt = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

const isHttpsUrl = (value) =>
  typeof value === "string" &&
  value.length <= 500 &&
  value.startsWith("https://") &&
  URL.canParse(value);

const matches = (pattern, value) => typeof value === "string" && pattern.test(value);

/** The app's catalogue entry schema as [check, what it requires] pairs. */
const ENTRY_RULES = [
  [
    (e) => matches(ID, e.id),
    "id must be lowercase letters, digits and dashes (1–64, no dash at either end)"
  ],
  [(e) => e.kind === "games" || e.kind === "puzzles", 'kind must be "games" or "puzzles"'],
  [(e) => isText(e.name, 1, 80), "name must be 1–80 characters"],
  [(e) => isText(e.description, 0, 400), "description must be at most 400 characters"],
  [(e) => isText(e.version, 1, 40), "version must be 1–40 characters"],
  [(e) => matches(UPDATED_AT, e.updatedAt), "updatedAt must be an ISO 8601 date"],
  [(e) => e.format === FORMAT, `format must be "${FORMAT}"`],
  [
    (e) => matches(ASSET, e.asset) && e.asset === `${e.id}.${FORMAT}`,
    `asset must be named <id>.${FORMAT}`
  ],
  [(e) => isInt(e.sizeBytes, 1, 20 * GIB), "sizeBytes must be a positive whole number"],
  [
    (e) => e.uncompressedBytes === undefined || isInt(e.uncompressedBytes, 1, 200 * GIB),
    "uncompressedBytes must be a positive whole number"
  ],
  [(e) => isInt(e.games, 0, 100_000_000), "games must be a whole number"],
  [
    (e) => e.players === undefined || isInt(e.players, 0, 10_000_000),
    "players must be a whole number"
  ],
  [(e) => matches(SHA256, e.sha256), "sha256 must be 64 lowercase hex characters"],
  [(e) => isText(e.source?.name, 1, 80), "source name must be 1–80 characters"],
  [(e) => isHttpsUrl(e.source?.url), "source url must be an https link"],
  [(e) => isText(e.licence?.name, 1, 80), "licence name must be 1–80 characters"],
  [(e) => isHttpsUrl(e.licence?.url), "licence url must be an https link"],
  [(e) => isText(e.attribution, 1, 300), "attribution must be 1–300 characters"]
];

/** Every way `entry` breaks the app's catalogue entry schema (none: an empty list). */
export function entryProblems(entry) {
  const fields = entry ?? {};
  return ENTRY_RULES.filter(([check]) => !check(fields)).map(([, requirement]) => requirement);
}

/**
 * `catalog` with `entry` in it: replacing the first entry with the same id (and dropping any later
 * repeat of it), or appended. Other entries are kept untouched and in order. A null catalogue is a
 * new one. Throws when the entry is invalid or the catalogue isn't one this format writes.
 */
export function mergeCatalogEntry(catalog, entry) {
  const problems = entryProblems(entry);
  if (problems.length > 0) throw new Error(`Invalid catalogue entry: ${problems.join("; ")}`);
  const current = catalog ?? { schemaVersion: SCHEMA_VERSION, databases: [] };
  if (current.schemaVersion !== SCHEMA_VERSION || !Array.isArray(current.databases)) {
    throw new Error(`The catalogue isn't a schema version ${SCHEMA_VERSION} catalogue`);
  }
  let replaced = false;
  const databases = [];
  for (const existing of current.databases) {
    if (existing?.id !== entry.id) databases.push(existing);
    else if (!replaced) {
      databases.push(entry);
      replaced = true;
    }
  }
  if (!replaced) databases.push(entry);
  if (databases.length > MAX_DATABASES) {
    throw new Error(`A catalogue lists at most ${MAX_DATABASES} databases`);
  }
  return { ...current, databases };
}

/** A whole number from a flag or stats value; anything else is left for validation to reject. */
function toInt(value) {
  if (value === undefined || value === "") return undefined;
  if (typeof value === "number") return value;
  return /^\d+$/.test(value) ? Number(value) : Number.NaN;
}

/** The catalogue entry the CLI flags (and build stats) describe, in the schema's field order. */
function entryFromFlags(flags, stats) {
  const text = (value) => (typeof value === "string" ? value.trim() : value);
  const entry = {
    id: flags.id,
    kind: flags.kind,
    name: text(flags.name),
    description: text(flags.description),
    version: text(flags.version),
    updatedAt: flags["updated-at"] ?? new Date().toISOString().slice(0, 10),
    asset: `${flags.id}.${FORMAT}`,
    format: FORMAT,
    sizeBytes: toInt(flags["size-bytes"]),
    uncompressedBytes: toInt(flags["uncompressed-bytes"] ?? stats.uncompressedBytes),
    games: toInt(flags.games ?? stats.games),
    players: toInt(flags.players ?? stats.players),
    sha256: flags.sha256,
    source: { name: text(flags["source-name"]), url: flags["source-url"] },
    licence: { name: text(flags.licence), url: flags["licence-url"] },
    attribution: text(flags.attribution)
  };
  if (entry.uncompressedBytes === undefined) delete entry.uncompressedBytes;
  if (entry.players === undefined) delete entry.players;
  return entry;
}

const FLAGS = [
  "catalog",
  "output",
  "stats",
  "id",
  "name",
  "version",
  "updated-at",
  "size-bytes",
  "uncompressed-bytes",
  "games",
  "players",
  "sha256",
  "source-name",
  "source-url",
  "licence",
  "licence-url",
  "attribution"
];

function readJson(path) {
  if (!existsSync(path)) return null;
  const text = readFileSync(path, "utf8");
  return text.trim() === "" ? null : JSON.parse(text);
}

function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      ...Object.fromEntries(FLAGS.map((flag) => [flag, { type: "string" }])),
      kind: { type: "string", default: "games" },
      description: { type: "string", default: "" }
    }
  });
  if (!values.catalog) throw new Error("--catalog <path> is required");
  const stats = values.stats ? (readJson(values.stats) ?? {}) : {};
  const entry = entryFromFlags(values, stats);
  const catalog = mergeCatalogEntry(readJson(values.catalog), entry);
  writeFileSync(values.output ?? values.catalog, `${JSON.stringify(catalog, null, 2)}\n`);
  console.error(
    `update-catalog: ${entry.id} ${entry.version} written (${catalog.databases.length} databases)`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(`update-catalog: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
