import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  COLOR_LITERAL,
  contrastFailures,
  contrastPairs,
  loadTokens,
  mixOklch,
  outputs,
  themeValues,
  toHex
} from "./generate-tokens.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = loadTokens();

test("the committed theme.css, tokens.css, themes.json and doop.json are what tokens.json generates", () => {
  for (const [path, text] of Object.entries(outputs(tokens))) {
    assert.ok(
      readFileSync(path, "utf8") === text,
      `${path} is stale: run \`pnpm generate:tokens\``
    );
  }
});

test("every theme defines every semantic token, in every theme block of the CSS", () => {
  const css = readFileSync(join(repoRoot, "packages/tokens/tokens.css"), "utf8");
  for (const theme of tokens.themes) {
    const values = themeValues(theme, tokens);
    assert.deepEqual(Object.keys(values), tokens.semanticNames, theme.id);
    for (const [name, value] of Object.entries(values)) {
      assert.ok(value.every(Number.isFinite), `${theme.id}: ${name} is not a colour`);
    }
    if (theme.id === "ashwamat-dark") continue;
    const block = css.split(`[data-theme="${theme.id}"] {`)[1]?.split("}")[0] ?? "";
    for (const name of tokens.semanticNames) {
      assert.match(block, new RegExp(`--color-${name}: oklch\\(`), `${theme.id}: --color-${name}`);
    }
  }
});

test("Ashwamat Dark and Light: every text pair and every solid label reaches 4.5:1", () => {
  for (const id of ["ashwamat-dark", "ashwamat-light"]) {
    const theme = tokens.themes.find((t) => t.id === id);
    assert.ok(contrastPairs(theme, tokens).length > 100, `${id}: too few pairs checked`);
    const failures = contrastFailures(theme, tokens).map(
      ({ fg, bg, ratio }) => `${fg} on ${bg}: ${ratio.toFixed(2)}`
    );
    assert.deepEqual(failures, [], id);
  }
});

test("community themes: contrast failures are reported, not thrown", (t) => {
  for (const theme of tokens.themes.filter(({ group }) => group !== "Ashwamat")) {
    const failures = contrastFailures(theme, tokens);
    const worst = failures.reduce((low, pair) => (pair.ratio < low.ratio ? pair : low), {
      ratio: Infinity
    });
    t.diagnostic(
      failures.length === 0
        ? `${theme.id}: every pair passes`
        : `${theme.id}: ${failures.length} pairs under 4.5:1, worst ${worst.fg} on ${worst.bg} ${worst.ratio.toFixed(2)}`
    );
  }
});

test("solid-fg is the theme colour that reads best on its solids", () => {
  const dracula = tokens.themes.find(({ id }) => id === "dracula");
  // Dracula's solids are all light, so its label is a background, not its near-white text.
  assert.equal(toHex(themeValues(dracula, tokens)["solid-fg"]), "#21222c");
});

test("mixing keeps a tint of the brand over a grey background in the brand's hue", () => {
  const grey = [0.3, 0.01, 230];
  const green = [0.75, 0.12, 130];
  const [, , hue] = mixOklch(grey, green, 0.18);
  assert.equal(hue, 130);
  const [lightness] = mixOklch(grey, green, 0.5);
  assert.ok(Math.abs(lightness - 0.525) < 1e-9);
});

test("tokens.json refuses bad names, unresolved steps and seeds outside the palette", () => {
  const base = JSON.parse(readFileSync(join(repoRoot, "packages/tokens/tokens.json"), "utf8"));
  const withSemantic = (token) =>
    JSON.stringify({ ...base, semantic: [{ title: "T", tokens: [token] }] });
  assert.throws(() =>
    loadTokens(
      withSemantic({ name: "--canvas", dark: "neutral.1", light: "neutral.1", description: "d" })
    )
  );
  assert.throws(() =>
    loadTokens(
      withSemantic({ name: "canvas", dark: "neutral.13", light: "neutral.1", description: "d" })
    )
  );
  assert.throws(() =>
    loadTokens(withSemantic({ name: "canvas", dark: "neutral.1", light: "neutral.1" }))
  );
  const nord = base.themes.find(({ id }) => id === "nord");
  const badSeed = { ...nord, seeds: { ...nord.seeds, accent: "nord99" } };
  assert.throws(() =>
    loadTokens(
      JSON.stringify({ ...base, themes: [...base.themes.filter((t) => t !== nord), badSeed] })
    )
  );
});

/**
 * Drift guard: an app's stylesheet may point a `--color-*` token at another (`var(...)`) but never
 * give one a colour of its own; the values live in packages/tokens/tokens.json.
 */
test("no CSS under apps/ declares a --color-* token with a literal colour", () => {
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    cwd: repoRoot,
    encoding: "utf8"
  })
    .split("\n")
    .filter((file) => /^apps\/.*\.css$/.test(file));
  assert.ok(files.length > 0, "found no CSS under apps/");
  const literal = new RegExp(String.raw`(--color-[\w-]+)\s*:\s*(${COLOR_LITERAL})`, "gi");
  const offenders = files.flatMap((file) =>
    [...readFileSync(join(repoRoot, file), "utf8").matchAll(literal)].map(
      ([, name, value]) => `${file}: ${name}: ${value}`
    )
  );
  assert.deepEqual(offenders, [], "colour tokens belong in packages/tokens/tokens.json");
});
