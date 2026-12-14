import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { PassThrough, Readable } from "node:stream";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { hasGithubToken, main, parseName, parseSize, stripBlocks, stripMarkers } from "./setup.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url));

test("parseName accepts kebab-case only", () => {
  assert.equal(parseName("volvo-offer"), "volvo-offer");
  assert.equal(parseName("  volvo2  "), "volvo2");
  for (const bad of ["", "Volvo", "volvo offer", "@x/y", "-a", "a-", "a--b", "mood-template"]) {
    assert.equal(parseName(bad), null, bad);
  }
});

test("parseSize: default, separators, garbage", () => {
  assert.deepEqual(parseSize(""), { width: 1920, height: 1080 });
  for (const s of ["1080x1920", "1080×1920", "1080 1920", " 1080 X 1920 "]) {
    assert.deepEqual(parseSize(s), { width: 1080, height: 1920 }, s);
  }
  for (const bad of ["abc", "0x5", "1920", "1920x", "19.5x10", "-1x5"]) assert.equal(parseSize(bad), null, bad);
});

test("hasGithubToken reads the npmrc", () => {
  const dir = mkdtempSync(join(tmpdir(), "npmrc-"));
  const yes = join(dir, "yes");
  writeFileSync(yes, "registry=https://registry.npmjs.org/\n//npm.pkg.github.com/:_authToken=abc\n");
  const empty = join(dir, "empty");
  writeFileSync(empty, "//npm.pkg.github.com/:_authToken=\n");
  const other = join(dir, "other");
  writeFileSync(other, "//registry.npmjs.org/:_authToken=abc\n");
  assert.equal(hasGithubToken(yes), true);
  assert.equal(hasGithubToken(empty), false);
  assert.equal(hasGithubToken(other), false);
  assert.equal(hasGithubToken(join(dir, "missing")), false);
});

test("stripBlocks removes one feature's blocks, stripMarkers the rest of the markers", () => {
  const text = [
    "a",
    "<!-- setup:feeds -->",
    "feeds 1",
    "<!-- /setup:feeds -->",
    "  // setup:!feeds",
    "  no feeds",
    "  // /setup:!feeds",
    "# setup:playlist",
    "playlist",
    "# /setup:playlist",
    "<!-- setup:feeds -->",
    "feeds 2",
    "<!-- /setup:feeds -->",
    "b",
  ].join("\n");
  assert.equal(
    stripBlocks(text, "feeds"),
    ["a", "  // setup:!feeds", "  no feeds", "  // /setup:!feeds", "# setup:playlist", "playlist", "# /setup:playlist", "b"].join("\n"),
  );
  assert.equal(stripMarkers(stripBlocks(text, "feeds")), ["a", "  no feeds", "playlist", "b"].join("\n"));
  assert.equal(stripMarkers(stripBlocks(text, "!feeds")), ["a", "feeds 1", "playlist", "feeds 2", "b"].join("\n"));
});

// --- runs on a copy of the starter -------------------------------------------------------------

/**
 * What degit would give: files git keeps (tracked, or new and not ignored), without the local spec/plan
 * docs. node_modules is a dir of symlinks, without @visualsolutions when withPackage is false.
 */
function makeCopy({ withPackage = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "mood-template-"));
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: REPO, encoding: "utf8" })
    .split("\0")
    .filter((f) => f && !f.startsWith("docs/superpowers/") && existsSync(join(REPO, f)));
  for (const f of files) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    cpSync(join(REPO, f), join(dir, f));
  }
  mkdirSync(join(dir, "node_modules"));
  for (const name of readdirSync(join(REPO, "node_modules"))) {
    if (!withPackage && name === "@visualsolutions") continue;
    symlinkSync(join(REPO, "node_modules", name), join(dir, "node_modules", name));
  }
  return dir;
}

async function run(root, answers, { argv = [], npmrcPath = "/nonexistent/.npmrc" } = {}) {
  const output = new PassThrough();
  let out = "";
  output.on("data", (d) => (out += d));
  const code = await main(argv, { input: Readable.from(answers.map((a) => a + "\n")), output, root, npmrcPath });
  return { code, out };
}

const read = (root, path) => readFileSync(join(root, path), "utf8");
const pkg = (root) => JSON.parse(read(root, "package.json"));

/** The dev server resolves imports itself (vite build also follows tsconfig paths, dev does not). */
async function devResolves(root, url) {
  const { createServer } = await import(join(root, "node_modules/vite/dist/node/index.js"));
  const server = await createServer({ root, configFile: join(root, "vite.config.ts"), logLevel: "silent", server: { port: 0, open: false } });
  try {
    return (await server.transformRequest(url)).code;
  } finally {
    await server.close();
  }
}

function build(root) {
  const bin = (name) => join(root, "node_modules", ".bin", name);
  // What npm run build runs before mtemplate compile (setup rewrote vite.config.ts and tsconfig.app.json).
  execFileSync(bin("oxlint"), ["."], { cwd: root, stdio: "pipe" });
  execFileSync(bin("oxfmt"), ["-c", ".oxfmtrc.json", "--check", "src/", "./vite.config.ts"], { cwd: root, stdio: "pipe" });
  execFileSync(bin("tsc"), ["-b"], { cwd: root, stdio: "pipe" });
  execFileSync(bin("vite"), ["build"], { cwd: root, stdio: "pipe" });
}

/** Files under root (not node_modules) whose text contains needle. */
function filesWith(root, needle) {
  const hits = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === "dist") continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (readFileSync(p, "utf8").includes(needle)) hits.push(relative(root, p));
    }
  };
  walk(root);
  return hits;
}

const FEEDS_FILES = ["src/hooks/useFeed.ts"];
const PLAYLIST_FILES = [
  "src/hooks/usePlaylistMedia.ts",
  "src/components/FadeImage.tsx",
  "src/components/FadeImage.scss",
  "src/utils/resample.ts",
  "src/config/devMedia.ts",
];
const SETUP_FILES = ["scripts/setup.mjs", "scripts/setup.test.mjs", "scripts/vendor.test.mjs"];

test("all yes, token", { timeout: 180_000 }, async () => {
  const root = makeCopy();
  const { code } = await run(root, ["demo-a", "1080x1920", "MM0VIS-1", "т", "т", "т", "т"]);
  assert.equal(code, 0);
  const p = pkg(root);
  assert.equal(p.name, "demo-a");
  assert.equal(p.version, "1.0.0");
  for (const s of ["setup", "predev", "prebuild"]) assert.equal(p.scripts[s], undefined, s);
  assert.ok(p.dependencies["@visualsolutions/player-api"]);
  assert.match(read(root, "src/config/design.ts"), /DESIGN_WIDTH = 1080;[\s\S]*DESIGN_HEIGHT = 1920;/);
  const claude = read(root, "CLAUDE.md");
  assert.match(claude, /^# .+\n\n## Ticket\n\nMM0VIS-1 — reference it in every commit message\.\n\n## What is this/);
  assert.match(claude, /## GitHub Packages auth/);
  assert.match(read(root, "src/components/DebugModal.tsx"), /new P2PClient\(/);
  assert.match(read(root, "docs/player-api.md"), /## P2PClient/);
  assert.doesNotMatch(claude, /vendor\/player-api|## Starter/);
  assert.deepEqual(filesWith(root, "setup:"), []);
  for (const f of [...FEEDS_FILES, ...PLAYLIST_FILES, ".npmrc"]) assert.ok(existsSync(join(root, f)), f);
  for (const f of [...SETUP_FILES, "vendor"]) assert.ok(!existsSync(join(root, f)), f);
  build(root);
});

test("all no, no token", { timeout: 180_000 }, async () => {
  const root = makeCopy({ withPackage: false });
  const { code } = await run(root, ["demo-b", "", "", "н", "н", "н", "н", "н"]);
  assert.equal(code, 0);
  const p = pkg(root);
  assert.equal(p.dependencies["@visualsolutions/player-api"], undefined);
  assert.match(read(root, "src/config/design.ts"), /DESIGN_WIDTH = 1920;[\s\S]*DESIGN_HEIGHT = 1080;/);
  for (const f of [...FEEDS_FILES, ...PLAYLIST_FILES, ...SETUP_FILES, ".npmrc"]) assert.ok(!existsSync(join(root, f)), f);
  // Not under a folder named dist: template repos ignore **/dist.
  assert.ok(existsSync(join(root, "vendor/player-api/index.js")));
  // The bare package name resolves too, not only subpaths.
  writeFileSync(join(root, "src/rootImport.ts"), 'export { getPlaylistItems } from "@visualsolutions/player-api";\n');
  for (const f of ["p2p.js", "p2p.d.ts", "analytics.js", "analytics.d.ts"]) assert.ok(!existsSync(join(root, "vendor/player-api", f)), f);
  for (const f of ["index.js", "index.d.ts"]) assert.doesNotMatch(read(root, join("vendor/player-api", f)), /\.\/(p2p|analytics)/, f);
  assert.doesNotMatch(read(root, "src/components/DebugModal.tsx") + read(root, "src/components/DebugModal.scss"), /p2p/i);
  for (const needle of ["useFeed", "usePlaylistMedia", "FadeImage.tsx", "resample.ts", "devMedia", "VITE_FEEDS_BASE", "setup:", "P2PClient"]) {
    assert.deepEqual(filesWith(root, needle), [], needle);
  }
  // Nothing outside vendor/ (its types still describe the whole player) names what setup removed.
  for (const needle of ["p2p", "P2P", "analytics", "Analytics", "FadeImage"]) {
    assert.deepEqual(filesWith(root, needle).filter((f) => !f.startsWith("vendor")), [], needle);
  }
  const claude = read(root, "CLAUDE.md");
  assert.doesNotMatch(claude, /GitHub Packages auth|## Ticket|## Starter/);
  assert.match(claude, /`@visualsolutions\/player-api` from `vendor\/`/);
  assert.match(claude, /│   └── ErrorScreen\.tsx/);
  assert.match(claude, /│   └── useHarmonyMedia\.ts/);
  assert.match(claude, /│   └── remoteEval\.ts/);
  assert.match(await devResolves(root, "/src/utils/playerParams.ts"), /vendor\/player-api\/player-params\.js/);
  assert.match(await devResolves(root, "/src/rootImport.ts"), /vendor\/player-api\/index\.js/);
  build(root);
});

test("invalid answers are asked again", async () => {
  const root = makeCopy();
  const { code, out } = await run(root, ["Bad Name", "demo-c", "abc", "", "", "х", "т", "т", "т", "т"]);
  assert.equal(code, 0, out);
  assert.equal(pkg(root).name, "demo-c");
  assert.match(read(root, "src/config/design.ts"), /DESIGN_WIDTH = 1920;/);
  assert.equal(out.match(/Назва/g)?.length, 2);
});

test("no token, P2P and Analytics kept in vendor", async () => {
  const root = makeCopy({ withPackage: false });
  const { code } = await run(root, ["demo-k", "", "", "н", "н", "т", "н", "т"]);
  assert.equal(code, 0);
  for (const f of ["p2p.js", "analytics.js"]) assert.ok(existsSync(join(root, "vendor/player-api", f)), f);
  assert.match(read(root, "vendor/player-api/index.js"), /\.\/p2p[\s\S]*\.\/analytics/);
  assert.match(read(root, "src/components/DebugModal.tsx"), /new P2PClient\(/);
});

test("token default follows the npmrc", async () => {
  const dir = mkdtempSync(join(tmpdir(), "npmrc-"));
  const npmrcPath = join(dir, ".npmrc");
  writeFileSync(npmrcPath, "//npm.pkg.github.com/:_authToken=abc\n");
  const withToken = makeCopy();
  await run(withToken, ["demo-f", "", "", "", "", "", ""], { npmrcPath });
  assert.ok(!existsSync(join(withToken, "vendor")));
  const without = makeCopy();
  await run(without, ["demo-g", "", "", "", "", "", "", ""]);
  assert.ok(existsSync(join(without, "vendor")));
  assert.ok(!existsSync(join(without, ".npmrc")));
});

test("a failing step changes nothing", async () => {
  const root = makeCopy();
  writeFileSync(join(root, "tsconfig.app.json"), "// a comment JSON.parse rejects\n" + read(root, "tsconfig.app.json"));
  const before = ["package.json", "CLAUDE.md", "vite.config.ts", ".npmrc"].map((f) => read(root, f));
  await assert.rejects(run(root, ["demo-i", "", "", "н", "н", "н", "н", "н"]));
  assert.deepEqual(["package.json", "CLAUDE.md", "vite.config.ts", ".npmrc"].map((f) => read(root, f)), before);
  for (const f of [...FEEDS_FILES, ...PLAYLIST_FILES, ...SETUP_FILES]) assert.ok(existsSync(join(root, f)), f);
});

test("a failing write changes nothing", async () => {
  const root = makeCopy();
  const files = ["package.json", "CLAUDE.md", "src/config/design.ts", "vendor/player-api/package.json"];
  const before = files.map((f) => read(root, f));
  const dir = join(root, "vendor/player-api");
  chmodSync(join(dir, "package.json"), 0o444);
  chmodSync(dir, 0o555);
  try {
    await assert.rejects(run(root, ["demo-j", "1280x720", "", "н", "н", "н", "н", "н"]));
  } finally {
    chmodSync(dir, 0o755);
    chmodSync(join(dir, "package.json"), 0o644);
  }
  assert.deepEqual(files.map((f) => read(root, f)), before);
  assert.deepEqual(readdirSync(dir).filter((f) => f.includes(".setup-")), []);
});

test("stdin closing early changes nothing", async () => {
  const root = makeCopy();
  const before = read(root, "package.json");
  const { code } = await run(root, ["demo-d", "1280x720"]);
  assert.equal(code, 1);
  assert.equal(read(root, "package.json"), before);
  assert.ok(existsSync(join(root, "scripts/setup.mjs")));
});

test("an already configured project is left alone", async () => {
  const root = makeCopy();
  const p = pkg(root);
  p.name = "demo-e";
  writeFileSync(join(root, "package.json"), JSON.stringify(p, null, 2) + "\n");
  const { code, out } = await run(root, []);
  assert.equal(code, 0);
  assert.match(out, /уже налаштований/);
  assert.ok(existsSync(join(root, "src/hooks/useFeed.ts")));
});

test("--if-needed without a terminal fails on an unconfigured project", async () => {
  const root = makeCopy();
  const { code, out } = await run(root, [], { argv: ["--if-needed"] });
  assert.equal(code, 1);
  assert.match(out, /npm run setup/);
});

test("--if-needed on a configured project is silent", async () => {
  const root = makeCopy();
  const p = pkg(root);
  p.name = "demo-h";
  writeFileSync(join(root, "package.json"), JSON.stringify(p, null, 2) + "\n");
  const { code, out } = await run(root, [], { argv: ["--if-needed"] });
  assert.equal(code, 0);
  assert.equal(out, "");
});

function withRemote(root, url) {
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["remote", "add", "origin", url], { cwd: root });
  return root;
}

test("--if-needed skips in the starter repo", async () => {
  // Clones made before the rename keep the old origin (GitHub redirects it).
  const urls = [
    "git@github.com:Vitaliy-GFL/mood-template.git",
    "https://github.com/Vitaliy-GFL/mood-template",
    "git@github.com:Vitaliy-GFL/vite-ts-vanilla-moodmedia.git",
  ];
  const results = await Promise.all(urls.map((url) => run(withRemote(makeCopy(), url), [], { argv: ["--if-needed"] })));
  for (const [i, { code, out }] of results.entries()) {
    assert.equal(code, 0, urls[i]);
    assert.equal(out, "", urls[i]);
  }
});

test("--if-needed still asks in a project with another remote", async () => {
  const { code } = await run(withRemote(makeCopy(), "git@github.com:x/not-mood-template.git"), [], { argv: ["--if-needed"] });
  assert.equal(code, 1);
});

test("dev and build run setup first", () => {
  const { scripts } = JSON.parse(readFileSync(join(REPO, "package.json"), "utf8"));
  assert.equal(scripts.predev, "node scripts/setup.mjs --if-needed");
  assert.equal(scripts.prebuild, "node scripts/setup.mjs --if-needed");
});

test("runs when started as a script", () => {
  const root = makeCopy();
  const p = pkg(root);
  p.name = "demo-j";
  writeFileSync(join(root, "package.json"), JSON.stringify(p, null, 2) + "\n");
  const out = execFileSync(process.execPath, [join(root, "scripts/setup.mjs")], { cwd: root, input: "", encoding: "utf8" });
  assert.match(out, /уже налаштований/);
});
