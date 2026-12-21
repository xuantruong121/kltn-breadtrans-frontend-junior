import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { arenaGameFrom } from "./games.ts";

describe("arenaGameFrom", () => {
  test("reads the game from ?game=, the duel when it is missing or unknown", () => {
    assert.equal(arenaGameFrom("blaster"), "blaster");
    assert.equal(arenaGameFrom("dungeon"), "dungeon");
    assert.equal(arenaGameFrom(null), "duel");
    assert.equal(arenaGameFrom("nope"), "duel");
  });
  test("the detective game opens unless the server says it is shut", () => {
    assert.equal(arenaGameFrom("mystery"), "mystery");
    assert.equal(arenaGameFrom("mystery", true), "mystery");
    assert.equal(arenaGameFrom("mystery", undefined), "mystery");
    assert.equal(arenaGameFrom("mystery", false), "duel");
  });
});
