import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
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
    "update vendor/player-api: cp node_modules/@visualsolutions/player-api/dist/* node_modules/@visualsolutions/player-api/package.json vendor/player-api/",
  );
});

// Template repos ignore **/dist, so the copy must not sit in a folder with that name.
test("vendor player-api is not under a dist folder", () => {
  assert.ok(existsSync(new URL("../vendor/player-api/index.js", import.meta.url)));
  assert.ok(!existsSync(new URL("../vendor/player-api/dist", import.meta.url)));
});
