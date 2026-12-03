// DUSTLINE GP — hand-in program for the make.fun racing game bounty.
//
// What it does, in order:
//   1. copies this repository's game/ and screenshots/ into the output
//      directory (MAKEFUN_OUTPUT_DIR when set, /output on the grader),
//   2. builds the entry's dossier from that copy with the kit's own
//      library, so the bytes are exactly what the scorer rebuilds and
//      compares against, caps and all,
//   3. writes the dossier as dossier.json beside the copied folders.
//
// It reads nothing from the network and nothing outside the repository,
// and running it twice writes the same bytes twice.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
for (const part of ['game', 'screenshots'] as const) {
  cpSync(join(repoDir, part), join(outputDir, part), { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);

console.log(`dustline-gp: game/ and screenshots/ copied, dossier.json written (${dossier.byteLength} bytes)`);
