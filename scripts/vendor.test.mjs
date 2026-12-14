import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

// vendor/player-api is what a project set up without a GitHub Packages token builds against:
// it must be the version the lock file installs.
test("vendor player-api matches the locked dependency", () => {
  const locked = readJson("../package-lock.json").packages["node_modules/@visualsolutions/player-api"].version;
  const vendored = readJson("../vendor/player-api/package.json").version;
  assert.equal(
    vendored,
    locked,
    "update vendor/player-api: cp -R node_modules/@visualsolutions/player-api/{dist,package.json} vendor/player-api/",
  );
});
