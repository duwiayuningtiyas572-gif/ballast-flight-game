// BALLAST entry program (Node 22, standard library only). Copies game/ and
// screenshots/ beside this file to /output and writes /output/dossier.json
// with the vendored make.fun library, exactly as the kit starter does. The
// dossier text cap is guarded here so a local run fails loudly, with the
// measured size, instead of shipping a dossier the grader would refuse.
// Outside the grader: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
const dossier = buildDossier(out, caps);
const bytes = Buffer.byteLength(dossier, 'utf8');
if (bytes > DOSSIER_MAX_BYTES) {
  console.error('dossier ' + bytes + ' bytes exceeds cap ' + DOSSIER_MAX_BYTES);
  process.exit(1);
}
writeFileSync(join(out, 'dossier.json'), dossier);
console.log('dossier.json ' + bytes + ' bytes');
