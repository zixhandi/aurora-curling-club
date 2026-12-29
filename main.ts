// Aurora Curling Club — entry point (Node 22, stdlib only).
//
// The game lives in game/ as static files (index.html plus nine small
// classic scripts under game/src/: rink geometry, physics, sweeping,
// scoring/ends/hammer, AI strategy, audio synth, arena render, HUD
// scoreboard, main; no network requests, plays offline in a desktop
// browser from file://). A full curling match: 4 ends (+ extra ends
// while tied), 6 stones per team per end, hammer rule, free guard
// zone, sweeping physics with measurable friction/curl effects, and a
// planning AI at 3 difficulty levels.
//
// This program copies game/ and screenshots/ to the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR locally) and writes
// dossier.json there with the vendored make.fun library, printing a
// one-line summary so a local run is easy to verify.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
const dossier = buildDossier(out, caps);
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`Aurora Curling Club: dossier.json written to ${out} (${dossier.length} bytes)`);
