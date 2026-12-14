// npm run setup: turns the mood-template starter into a new template. Asks every question first and
// only then changes files, so an interrupted run leaves the starter as it was. Removes itself at the end.
// Blocks between `setup:<feature>` and `/setup:<feature>` lines are removed when the feature is off,
// `setup:!<feature>` blocks when it is on; the marker lines themselves always go.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const STARTER_NAME = "mood-template";
const DEFAULT_SIZE = { width: 1920, height: 1080 };

const FEATURE_FILES = {
  feeds: ["src/hooks/useFeed.ts"],
  playlist: [
    "src/hooks/usePlaylistMedia.ts",
    "src/components/FadeImage.tsx",
    "src/components/FadeImage.scss",
    "src/utils/resample.ts",
    "src/config/devMedia.ts",
  ],
};
const MARKED_FILES = [
  "CLAUDE.md",
  "docs/player-api.md",
  "docs/styling.md",
  ".env.development",
  ".env.production",
  "src/vite-env.d.ts",
  "src/components/DebugModal.tsx",
  "src/components/DebugModal.scss",
];
// Package modules nothing else in the starter needs: left out of vendor/ when not wanted.
const VENDOR_MODULES = ["p2p", "analytics"];
const SETUP_FILES = ["scripts/setup.mjs", "scripts/setup.test.mjs", "scripts/vendor.test.mjs"];
const PLAYER_API = "@visualsolutions/player-api";

export function parseName(input) {
  const name = input.trim();
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) && name !== STARTER_NAME ? name : null;
}

export function parseSize(input) {
  const s = input.trim();
  if (!s) return { ...DEFAULT_SIZE };
  const m = /^(\d+)\s*(?:[x×]|\s)\s*(\d+)$/i.exec(s);
  if (!m) return null;
  const width = Number(m[1]);
  const height = Number(m[2]);
  return width > 0 && height > 0 ? { width, height } : null;
}

export function hasGithubToken(npmrcPath) {
  if (!existsSync(npmrcPath)) return false;
  return /^\/\/npm\.pkg\.github\.com\/:_authToken=\S+/m.test(readFileSync(npmrcPath, "utf8"));
}

const markerRe = /^\s*(?:<!--|#|\/\/|\{\/\*)\s*(\/?)setup:(!?[a-z0-9-]+)\s*(?:-->|\*\/\})?\s*$/;

export function stripBlocks(text, feature) {
  const out = [];
  let skipping = false;
  for (const line of text.split("\n")) {
    const m = markerRe.exec(line);
    if (m && m[2] === feature) {
      skipping = m[1] !== "/";
      continue;
    }
    if (!skipping) out.push(line);
  }
  return out.join("\n");
}

export function stripMarkers(text) {
  return text
    .split("\n")
    .filter((line) => !markerRe.test(line))
    .join("\n");
}

function replaceOnce(text, from, to, path) {
  if (!text.includes(from)) throw new Error(`${path}: "${from}" not found`);
  return text.replace(from, to);
}

export function applySetup(root, { name, width, height, ticket, feeds, playlist, p2p, token, analytics }) {
  // Every new text is worked out first and nothing touches the disk until all of them are: a step
  // that throws (an edited vite.config.ts, a tsconfig with comments) leaves the starter untouched.
  const writes = new Map();
  const removals = [];
  const editFile = (path, fn) => writes.set(path, fn(writes.get(path) ?? readFileSync(join(root, path), "utf8")));
  const remove = (path) => removals.push(path);

  editFile("package.json", (text) => {
    const pkg = JSON.parse(text);
    pkg.name = name;
    pkg.version = "1.0.0";
    for (const s of ["setup", "predev", "prebuild"]) delete pkg.scripts[s];
    if (!token) delete pkg.dependencies[PLAYER_API];
    return JSON.stringify(pkg, null, 2) + "\n";
  });

  editFile("src/config/design.ts", (text) =>
    text.replace(/DESIGN_WIDTH = \d+/, `DESIGN_WIDTH = ${width}`).replace(/DESIGN_HEIGHT = \d+/, `DESIGN_HEIGHT = ${height}`),
  );

  const features = { feeds, playlist, p2p, token };
  for (const [feature, on] of Object.entries(FEATURE_FILES)) if (!features[feature]) on.forEach(remove);
  for (const path of MARKED_FILES) {
    if (!existsSync(join(root, path))) continue;
    editFile(path, (text) => {
      text = stripBlocks(text, "starter");
      for (const [feature, on] of Object.entries(features)) text = stripBlocks(text, on ? `!${feature}` : feature);
      return stripMarkers(text);
    });
  }

  if (ticket) {
    editFile("CLAUDE.md", (text) =>
      text.replace(/^(# .*\n)/, `$1\n## Ticket\n\n${ticket} — reference it in every commit message.\n`),
    );
  }

  if (token) {
    remove("vendor");
  } else {
    // The copy is flat (no dist/: template repos ignore **/dist), so its package.json must point there too.
    editFile("vendor/player-api/package.json", (text) => text.replaceAll('"./dist/', '"./'));
    const wanted = { p2p, analytics };
    for (const mod of VENDOR_MODULES) {
      if (wanted[mod]) continue;
      remove(`vendor/player-api/${mod}.js`);
      remove(`vendor/player-api/${mod}.d.ts`);
      for (const index of ["vendor/player-api/index.js", "vendor/player-api/index.d.ts"]) {
        editFile(index, (text) => replaceOnce(text, `export * from "./${mod}";\n`, "", index));
      }
    }
    remove(".npmrc");
    editFile("vite.config.ts", (text) =>
      replaceOnce(
        text,
        `"@": __dirname + "/src",\n`,
        `"@": __dirname + "/src",\n      "${PLAYER_API}": resolve(__dirname, "vendor/player-api"),\n`,
        "vite.config.ts",
      ),
    );
    editFile("tsconfig.app.json", (text) => {
      const config = JSON.parse(text);
      config.compilerOptions.paths[PLAYER_API] = ["./vendor/player-api/index.d.ts"];
      config.compilerOptions.paths[`${PLAYER_API}/*`] = ["./vendor/player-api/*"];
      return JSON.stringify(config, null, 2) + "\n";
    });
  }

  SETUP_FILES.forEach(remove);

  // Into temporary files first, so a failed write (no permission, full disk) leaves the starter
  // untouched; then renamed in place, package.json last: its name marks the project as set up.
  const order = [...writes.keys()].filter((path) => path !== "package.json").concat("package.json");
  const temp = (path) => join(root, `${path}.setup-tmp`);
  try {
    for (const path of order) writeFileSync(temp(path), writes.get(path));
  } catch (error) {
    for (const path of order) rmSync(temp(path), { force: true });
    throw error;
  }
  for (const path of order) renameSync(temp(path), join(root, path));
  for (const path of removals) rmSync(join(root, path), { recursive: true, force: true });
}

/**
 * The starter repo itself, where dev and build must not ask: its origin is …/mood-template, or the
 * repo's old name in clones made before the rename (renaming on GitHub leaves local remotes as they are).
 */
export function isStarterRepo(root) {
  try {
    const url = execFileSync("git", ["config", "--get", "remote.origin.url"], { cwd: root, encoding: "utf8", stdio: "pipe" });
    return /[/:](mood-template|vite-ts-vanilla-moodmedia)(\.git)?$/.test(url.trim());
  } catch {
    return false; // no git, no repo or no origin
  }
}

/** Asks questions over a line iterator; lines that came in before a question are kept, not lost. */
function makeAsker(input, output) {
  const rl = createInterface({ input, output, terminal: Boolean(input.isTTY && output.isTTY) });
  const lines = rl[Symbol.asyncIterator]();
  let closed = false;
  rl.on("close", () => (closed = true));
  async function ask(prompt, parse) {
    for (;;) {
      // Through readline, not output.write: in a terminal it redraws the line from its own prompt
      // on every edit (Backspace), and a prompt it does not know would turn into "> ". Piped input
      // closes it while its lines are still queued; those need the prompt written directly.
      if (closed) {
        output.write(prompt);
      } else {
        rl.setPrompt(prompt);
        rl.prompt();
      }
      // oxlint-disable-next-line no-await-in-loop -- one answer at a time, by design
      const { value, done } = await lines.next();
      if (done) return undefined;
      const result = parse(value);
      if (result !== null) return result;
      output.write("Не підходить, ще раз.\n");
    }
  }
  return { ask, close: () => rl.close() };
}

const yesNo = (fallback) => (input) => {
  const a = input.trim().toLowerCase();
  if (!a) return fallback;
  if (["т", "так", "y", "yes"].includes(a)) return true;
  if (["н", "ні", "n", "no"].includes(a)) return false;
  return null;
};

export async function main(argv, { input, output, root, npmrcPath }) {
  const ifNeeded = argv.includes("--if-needed");
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  if (pkg.name !== STARTER_NAME) {
    if (!ifNeeded) output.write(`Проєкт уже налаштований (${pkg.name}).\n`);
    return 0;
  }
  if (ifNeeded && isStarterRepo(root)) return 0;
  if (ifNeeded && !input.isTTY) {
    output.write("Проєкт не налаштований: запусти npm run setup.\n");
    return 1;
  }

  const tokenDefault = hasGithubToken(npmrcPath);
  const { ask, close } = makeAsker(input, output);
  try {
    const name = await ask("Назва темплейта (kebab-case): ", parseName);
    if (name === undefined) return aborted(output);
    const size = await ask(`Розмір [${DEFAULT_SIZE.width}x${DEFAULT_SIZE.height}]: `, parseSize);
    if (size === undefined) return aborted(output);
    const ticket = await ask("Тікет ClickUp [пропустити]: ", (s) => s.trim());
    if (ticket === undefined) return aborted(output);
    const feeds = await ask("Фіди потрібні? (т/н) [т]: ", yesNo(true));
    if (feeds === undefined) return aborted(output);
    const playlist = await ask("Медіа з плейліста потрібні? (т/н) [т]: ", yesNo(true));
    if (playlist === undefined) return aborted(output);
    const p2p = await ask("P2P потрібен? (т/н) [н]: ", yesNo(false));
    if (p2p === undefined) return aborted(output);
    const token = await ask(`Є токен GitHub Packages? (т/н) [${tokenDefault ? "т" : "н"}]: `, yesNo(tokenDefault));
    if (token === undefined) return aborted(output);
    // Only the vendored copy can leave analytics out; the registry package is used as is.
    const analytics = token ? true : await ask("Analytics потрібна? (т/н) [н]: ", yesNo(false));
    if (analytics === undefined) return aborted(output);

    applySetup(root, { name, ...size, ticket, feeds, playlist, p2p, token, analytics });
  } finally {
    close();
  }
  output.write("Готово. Запусти npm install, щоб оновити package-lock.json.\n");
  return 0;
}

function aborted(output) {
  output.write("\nПерервано, нічого не змінено.\n");
  return 1;
}

// Not import.meta.main: Node before 24.2 has none, and the script would quietly do nothing there.
// realpath: import.meta.url is resolved through symlinks (/var → /private/var on macOS), argv[1] is not.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const code = await main(process.argv.slice(2), {
    input: process.stdin,
    output: process.stdout,
    root: process.cwd(),
    npmrcPath: join(homedir(), ".npmrc"),
  });
  process.exitCode = code;
}
