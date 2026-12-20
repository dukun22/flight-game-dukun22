// Canyon Ace — Ring Run: make.fun entry builder (Node 22, no dependencies).
//
// Copies the playable game and its screenshots into /output, then writes the
// dossier with the vendored make.fun library so the scorer can verify that
// what was handed in is exactly what buildDossier reads back.
//
//   node main.ts
//
// The game itself is static files under game/ (index.html + ES modules +
// one stylesheet, zero network requests). Screenshots are deterministic
// renders of the real game via ?shot=1..4, captured at 1280x480.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { buildDossier } from './vendor/makefun-game.ts';

const OUT = '/output';
const GAME_NAME = 'Canyon Ace — Ring Run';
const BOUNTY = 'best-flight-game-20261219-1200';
const COURSES = 10;
const TOTAL_RINGS = 145;

mkdirSync(OUT, { recursive: true });
cpSync('game', `${OUT}/game`, { recursive: true });
cpSync('screenshots', `${OUT}/screenshots`, { recursive: true });

const dossier = buildDossier(OUT, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(`${OUT}/dossier.json`, dossier);

console.log(`${GAME_NAME} (${BOUNTY})`);
console.log(`  ${COURSES} courses, ${TOTAL_RINGS} rings, chase + cockpit cameras, 4 screenshots`);
console.log(`  dossier.json written (${dossier.length} bytes) to ${OUT}`);
