// Hand-in for Apex Circuit: the game is this repository's game/ folder, plain static files
// a desktop browser loads offline (index.html plus its ES modules, no library, no network),
// and this program copies it, with the screenshots, to /output and writes /output/dossier.json
// with the vendored make.fun library. Before it writes anything it checks the things the
// scorer would refuse: the screenshot count, their size and pixel shape, the HUD the game
// must draw, and any stray network reference in the game's own source.
//
// Serve it locally with `node serve.ts`, or check the hand-in with
//   MAKEFUN_OUTPUT_DIR=out node main.ts

import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const HUD_IDS = ['hud-lap', 'hud-speed', 'hud-pos', 'hud-time', 'finish-panel'];
const MAX_LONG_SIDE = 1280;
const MIN_SHORT_SIDE = 480;

/** Width and height of a PNG or JPEG file, read from its header alone. */
function imageSize(bytes: Buffer): { width: number; height: number; kind: string } | null {
  if (bytes.length > 24 && bytes.toString('ascii', 1, 4) === 'PNG') {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), kind: 'png' };
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = bytes[offset + 1];
      const length = bytes.readUInt16BE(offset + 2);
      const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isFrame) {
        return {
          height: bytes.readUInt16BE(offset + 5),
          width: bytes.readUInt16BE(offset + 7),
          kind: 'jpeg',
        };
      }
      offset += 2 + length;
    }
  }
  return null;
}

/** A screenshot of a drawn scene has hundreds of distinct byte values; a blank fill has a few. */
function distinctByteValues(bytes: Buffer): number {
  const seen = new Uint8Array(256);
  let count = 0;
  for (const byte of bytes) {
    if (seen[byte] === 0) {
      seen[byte] = 1;
      count += 1;
    }
  }
  return count;
}

function listFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...listFiles(path));
    else found.push(path);
  }
  return found;
}

const problems: string[] = [];
const notes: string[] = [];

function check(condition: boolean, message: string) {
  if (!condition) problems.push(message);
}

/** Screenshots: count, weight, pixel shape, and that each one is a photograph of pixels. */
function checkScreenshots() {
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/: missing (3 or 4 are required)');
    return;
  }
  const files = readdirSync(shotsDir)
    .filter((name) => /\.(png|jpe?g)$/i.test(name))
    .sort()
    .map((name) => join(shotsDir, name));
  check(files.length >= 3 && files.length <= 4, `screenshots/: ${files.length} images, need 3 to 4`);
  for (const file of files) {
    const bytes = readFileSync(file);
    const size = imageSize(bytes);
    const name = relative(shotsDir, file);
    check(Boolean(size), `screenshots/${name}: not a PNG or JPEG`);
    check(bytes.length <= caps.screenshots.max_bytes, `screenshots/${name}: ${bytes.length} bytes over 262144`);
    check(bytes.length >= 12_000, `screenshots/${name}: only ${bytes.length} bytes, too little to show the race`);
    if (size) {
      const long = Math.max(size.width, size.height);
      const short = Math.min(size.width, size.height);
      check(long <= MAX_LONG_SIDE, `screenshots/${name}: ${size.width}x${size.height} long side over ${MAX_LONG_SIDE}`);
      check(short >= MIN_SHORT_SIDE, `screenshots/${name}: ${size.width}x${size.height} short side under ${MIN_SHORT_SIDE}`);
      notes.push(`shot ${name}: ${size.kind} ${size.width}x${size.height}, ${bytes.length} bytes`);
      const variety = distinctByteValues(bytes);
      check(variety >= 200, `screenshots/${name}: only ${variety} distinct byte values — a blank canvas`);
      notes.push(`shot ${name}: ${variety} distinct byte values, so the canvas was painted`);
    }
  }
  return files;
}

/** The page: the HUD the judge must read, one canvas, and nothing that loads off the machine. */
function checkPage() {
  const page = join(gameDir, 'index.html');
  check(existsSync(page), 'game/index.html: missing');
  if (!existsSync(page)) return;
  const html = readFileSync(page, 'utf8');
  check(statSync(page).size <= 1024 * 1024, 'game/index.html: over 1 MiB');
  for (const id of HUD_IDS) {
    check(html.includes(`id="${id}"`), `game/index.html: no #${id} the reader needs`);
  }
  check(/<canvas[^>]+id="track"/.test(html), 'game/index.html: no <canvas id="track">');
  check(/type="module"/.test(html), 'game/index.html: loads no module');
}

/** Every reachable source file must be local: one http(s) reference fails the gate. */
function checkOffline() {
  const files = existsSync(gameDir) ? listFiles(gameDir) : [];
  for (const file of files) {
    if (!/\.(html|js|mjs|css|json)$/i.test(file)) continue;
    const text = readFileSync(file, 'utf8');
    const name = relative(here, file);
    const remote = text.match(/https?:\/\/[^\s"'`)]+/i);
    check(!remote, `game/${relative(gameDir, file)}: loads ${remote?.[0] ?? 'a network URL'} — the game must be offline`);
    check(!/@import\s+url\(/i.test(text), `game/${relative(gameDir, file)}: @import url() in CSS`);
  }
  notes.push(`offline scan: ${files.length} files under game/ read, no network reference`);
}

function checkBudget() {
  const files = existsSync(gameDir) ? listFiles(gameDir) : [];
  let bytes = 0;
  for (const file of files) bytes += statSync(file).size;
  check(files.length <= caps.game_max_files, `game/: ${files.length} files over ${caps.game_max_files}`);
  check(bytes <= caps.game_max_bytes, `game/: ${bytes} bytes over ${caps.game_max_bytes}`);
  notes.push(`game/ budget: ${files.length} files, ${(bytes / 1024).toFixed(1)} KiB`);
}

function main() {
  checkScreenshots();
  checkPage();
  checkOffline();
  checkBudget();

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(gameDir, join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(shotsDir)) cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    problems.push(`dossier: ${err.message}`);
  }

  const dossier = join(out, 'dossier.json');
  if (existsSync(dossier)) {
    notes.push(`dossier.json: ${statSync(dossier).size} bytes at ${dossier}`);
  }

  for (const note of notes) console.log(`ok   ${note}`);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`FAIL ${problem}`);
    process.exitCode = 1;
    return;
  }
  console.log(`ok   hand-in written to ${out}: game/, screenshots/, dossier.json`);
}

main();