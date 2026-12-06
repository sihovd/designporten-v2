// Utviklingshjelp: node tests/se.mjs <bredde> <hoyde> <mappe> [hold|alle]
// Tar skjermbilder ved hver stasjon og midt i hver overgang.
import { mkdirSync } from 'node:fs';
import { startNettleser } from './nettleser.mjs';
const [bredde, hoyde, mappe, hva = 'alle', url = 'http://localhost:4173/?intro=0&idle=0'] = process.argv.slice(2);
mkdirSync(mappe, { recursive: true });
const b = await startNettleser();
const s = await b.newPage({ viewport: { width: +bredde, height: +hoyde }, deviceScaleFactor: 1 });
s.on('console', (m) => { if (m.type() === 'error') console.log('KONSOLL', m.text()); });
s.on('pageerror', (e) => console.log('FEIL', e.message));
await s.goto(url);
await s.waitForTimeout(600);
const sentre = await s.evaluate(() => window.__reise.stasjoner.map((id) => { const r = document.querySelector(`[data-stasjon="${id}"]`).getBoundingClientRect(); return r.top + scrollY + r.height / 2; }));
const ider = await s.evaluate(() => window.__reise.stasjoner);
const maks = await s.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const skudd = async (y, navn) => {
  await s.evaluate((yy) => scrollTo({ top: yy, behavior: 'instant' }), Math.max(0, Math.min(maks, y)));
  await s.waitForTimeout(250);
  await s.screenshot({ path: `${mappe}/${navn}.png` });
};
for (let i = 0; i < sentre.length; i++) {
  const nr = String(i).padStart(2, '0');
  await skudd(sentre[i] - hoyde / 2, `${bredde}-${nr}a-${ider[i]}`);
  if (hva === 'alle' && i < sentre.length - 1) await skudd((sentre[i] + sentre[i + 1]) / 2 - hoyde / 2, `${bredde}-${nr}b-overgang`);
}
await b.close();
