import { z } from "zod";

/**
 * The downloadable databases' catalogue: `catalog.json`, an asset of the repository's one
 * `databases` GitHub release (docs/databases.md). Each database is another asset of that release,
 * named by its id (`lumbras-elite-2400.pgn.zst`) and replaced in place when it is republished, so
 * every URL here stays the same forever. The publishing workflow (.github/workflows/databases.yml)
 * writes the catalogue; the app reads only it and the assets it lists.
 */

export const DATABASE_RELEASE_BASE_URL =
  "https://github.com/ayush-porwal/chatrunga/releases/download/databases/";

export const DATABASE_CATALOG_URL = `${DATABASE_RELEASE_BASE_URL}catalog.json`;

/** The catalogue format this app reads; a catalogue of another major version is not read at all. */
export const DATABASE_CATALOG_SCHEMA_VERSION = 1;

/** Kinds the catalogue may list; the app installs the ones it knows how to use (games). */
const catalogKindSchema = z.enum(["games", "puzzles"]);

const httpsUrlSchema = z
  .string()
  .max(500)
  .url()
  .refine((value) => value.startsWith("https://"), "Only https links");

/** A database id: also the start of its asset's name, so it is kept to safe characters. */
export const catalogIdSchema = z
  .string()
  .regex(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/, "Lowercase letters, digits and dashes");

const shortText = (max: number) => z.string().trim().min(1).max(max);

export const catalogDatabaseSchema = z
  .object({
    id: catalogIdSchema,
    kind: catalogKindSchema,
    name: shortText(80),
    description: z.string().trim().max(400).default(""),
    version: shortText(40),
    /** When this version was published (ISO 8601 date or date-time). */
    updatedAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}(?:T[\d:.]+(?:Z|[+-]\d{2}:\d{2}))?$/, "An ISO 8601 date"),
    /** The release asset holding the database: `<id>.<format>`. */
    asset: z.string().regex(/^[a-z0-9][a-z0-9.-]{0,120}$/),
    format: z.literal("pgn.zst"),
    /** The asset's exact size in bytes (up to 20 GB). */
    sizeBytes: z
      .number()
      .int()
      .positive()
      .max(20 * 1024 ** 3),
    uncompressedBytes: z
      .number()
      .int()
      .positive()
      .max(200 * 1024 ** 3)
      .optional(),
    games: z.number().int().min(0).max(100_000_000),
    players: z.number().int().min(0).max(10_000_000).optional(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    source: z.object({ name: shortText(80), url: httpsUrlSchema }),
    licence: z.object({ name: shortText(80), url: httpsUrlSchema }),
    /** The credit line shown wherever the database's games or statistics are. */
    attribution: shortText(300)
  })
  .refine((entry) => entry.asset === `${entry.id}.${entry.format}`, {
    message: "The asset must be named <id>.<format>",
    path: ["asset"]
  });

export type CatalogDatabase = z.infer<typeof catalogDatabaseSchema>;

export type DatabaseCatalog = {
  schemaVersion: number;
  databases: CatalogDatabase[];
};

/**
 * Reads a fetched catalogue strictly, entry by entry: an entry of an unknown kind, or one that
 * doesn't match the schema, is skipped (the rest still show), and a repeated id keeps its first
 * entry. Throws when the document itself isn't a catalogue this app can read.
 */
export function parseDatabaseCatalog(input: unknown): DatabaseCatalog {
  const envelope = z
    .object({
      schemaVersion: z.number().int().min(1),
      databases: z.array(z.unknown()).max(200)
    })
    .parse(input);
  if (envelope.schemaVersion !== DATABASE_CATALOG_SCHEMA_VERSION) {
    throw new Error(`Catalogue schema version ${envelope.schemaVersion} isn't supported`);
  }
  const seen = new Set<string>();
  const databases: CatalogDatabase[] = [];
  for (const candidate of envelope.databases) {
    const parsed = catalogDatabaseSchema.safeParse(candidate);
    if (!parsed.success || seen.has(parsed.data.id)) continue;
    seen.add(parsed.data.id);
    databases.push(parsed.data);
  }
  return { schemaVersion: envelope.schemaVersion, databases };
}

/** Where a catalogue entry's asset downloads from (the release's stable asset URL). */
export function catalogAssetUrl(entry: Pick<CatalogDatabase, "asset">): string {
  return `${DATABASE_RELEASE_BASE_URL}${entry.asset}`;
}

/**
 * Hosts a catalogue or database download may reach: github.com, and the storage GitHub redirects
 * release downloads to.
 */
const DOWNLOAD_HOSTS = new Set([
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com"
]);

/** Whether a catalogue / database request (or a redirect it follows) may go to `url`. */
export function isAllowedDatabaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && DOWNLOAD_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}
