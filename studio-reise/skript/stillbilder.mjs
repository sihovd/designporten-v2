// Lager stillbildene som vises i stille modus, uten JavaScript og på prosjektsidene.
// Kjør: npm run build && npm run preview (i et annet vindu) && npm run stillbilder
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startNettleser } from '../tests/nettleser.mjs';

const ut = resolve(dirname(fileURLToPath(import.meta.url)), '../public/stillbilder');
mkdirSync(ut, { recursive: true });
const url = process.env.STUDIO_URL || 'http://localhost:4173/';
const b = await startNettleser();
const s = await b.newPage({ viewport: { width: 1200, height: 800 } });
await s.goto(`${url}?intro=0&idle=0&motion=1`);
await s.waitForFunction(() => window.__reise && window.__reise.bevegelse());
const ider = await s.evaluate(() => window.__reise.stasjoner);
for (const id of ider) {
  if (id === 'portal-start') continue; // forsiden bruker portal-slutt, som har rene ben
  const band = id === 'flette' || id === 'samling';
  const [w, h] = band ? [1600, 560] : [1000, 800];
  const innfelt = band ? [0, 0.06, 1, 0.88] : [0.08, 0.05, 0.84, 0.9];
  const data = await s.evaluate(([i, ww, hh, inn]) => window.__reise.still(i, ww, hh, inn), [id, w, h, innfelt]);
  if (!data.startsWith('data:image/webp')) throw new Error(`Fikk ikke bilde for ${id}`);
  writeFileSync(resolve(ut, `${id}.webp`), Buffer.from(data.split(',')[1], 'base64'));
  console.log(id, w, h);
}
await b.close();
