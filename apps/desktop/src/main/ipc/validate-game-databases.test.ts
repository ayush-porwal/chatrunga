import { describe, expect, it } from "vitest";
import {
  parseGameDatabaseGameId,
  parseGameDatabaseId,
  parseGameDatabaseSearch
} from "./validate-game-databases";

describe("game database IPC inputs", () => {
  it("takes only ids that can name a file inside the databases folder", () => {
    expect(parseGameDatabaseId("lichess-broadcasts")).toBe("lichess-broadcasts");
    for (const id of ["../evil", "UPPER", "a/b", "", "-dash", 7]) {
      expect(() => parseGameDatabaseId(id)).toThrow(/game database id/);
    }
  });

  it("rebuilds a search from known fields within bounds", () => {
    expect(
      parseGameDatabaseSearch({
        databaseId: "elite",
        player: "Carlsen",
        offset: 0,
        limit: 50,
        extra: true
      })
    ).toStrictEqual({ databaseId: "elite", player: "Carlsen", offset: 0, limit: 50 });
    expect(() =>
      parseGameDatabaseSearch({ databaseId: "elite", player: "x", offset: 0, limit: 5000 })
    ).toThrow(/limit/);
    expect(() =>
      parseGameDatabaseSearch({ databaseId: "elite", player: "a\u0000", offset: 0, limit: 5 })
    ).toThrow(/player/);
    expect(() => parseGameDatabaseGameId(0)).toThrow(/game id/);
  });
});
