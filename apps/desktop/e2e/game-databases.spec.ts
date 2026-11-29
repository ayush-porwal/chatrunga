// Game databases: a catalogue database installed from the databases release (answered from
// generated files), credited on its card, browsed, and one of its games opened on the board.
import { expect, mainRecord, routeToFile, sidebar, skipWelcome, test } from "./app";
import { GAME_DATABASE_ASSET_URL, GAME_DATABASE_CATALOG_URL, writeGameDatabase } from "./fixtures";

test("installs a catalogue game database, credits it, and opens one of its games", async ({
  launch,
  profile
}) => {
  const { app, page } = await launch();
  const files = writeGameDatabase(profile);
  await routeToFile(app, GAME_DATABASE_CATALOG_URL, files.catalog);
  await routeToFile(app, GAME_DATABASE_ASSET_URL, files.asset);
  await skipWelcome(page);
  await sidebar(page).getByRole("button", { name: "Databases", exact: true }).click();

  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "E2E Elite" }) });
  await expect(card).toContainText("E2E Source · CC BY-NC 4.0");
  // The catalogue's bad entry is skipped; Lichess's broadcasts can't be listed with the network
  // off, which a notice says while the rest still shows.
  await expect(page.getByRole("heading", { name: "bad" })).toHaveCount(0);
  await expect(page.getByText("Some game databases couldn't be listed")).toBeVisible();

  await card.getByRole("button", { name: "Install", exact: true }).click();
  const browse = card.getByRole("button", { name: "Browse games" });
  await expect(browse).toBeVisible({ timeout: 30_000 });
  await expect(card).toContainText("Installed");
  const record = await mainRecord(app);
  expect(record.workers.some((file) => file.endsWith("game-database-import-worker.js"))).toBe(true);

  await browse.click();
  const dialog = page.getByRole("dialog", { name: "E2E Elite" });
  await expect(dialog).toContainText("E2E Source · CC BY-NC 4.0");
  await dialog.getByRole("searchbox", { name: "Search by player" }).fill("Carlsen");
  await expect(dialog.getByRole("button", { name: /Nakamura/ })).toHaveCount(0);
  await dialog
    .getByRole("button", { name: /Carlsen, Magnus \(2850\) – Anand, Viswanathan/ })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("tree", { name: "Game moves" }).getByRole("button", { name: "Bb5", exact: true })
  ).toBeVisible();
});
