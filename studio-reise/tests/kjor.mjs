/**
 * Akseptansetest for scrollreisen. Kjører mot produksjonsbuilden (npm run preview).
 * Bruk: node tests/kjor.mjs [url] [--rask]
 * Skriver skjermbilder til tests/skudd/ og resultat til tests/rapport.json.
 */
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ARGS = process.argv.slice(2);
const URL = (ARGS.find((a) => a.startsWith('http')) ?? 'http://localhost:4173/').replace(/\/?$/, '/');
const RASK = ARGS.includes('--rask');
const HER = dirname(fileURLToPath(import.meta.url));
const UT = join(HER, 'skudd');
mkdirSync(UT, { recursive: true });

const rapport = { url: URL, tid: new Date().toISOString(), sjekker: [], ytelse: {}, feil: [] };
const sjekk = (navn, ok, detalj = '') => {
  rapport.sjekker.push({ navn, ok: !!ok, detalj });
  console.log((ok ? '  ok   ' : '  FEIL ') + navn + (detalj ? ` — ${detalj}` : ''));
};

const b = await chromium.launch();
rapport.nettleser = `Chromium ${b.version()} (hodeløs, programvare-rendering)`;

async function side(w, h, { query = '?intro=0', rolig = false, js = true, skala = 1 } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: skala, reducedMotion: rolig ? 'reduce' : 'no-preference', javaScriptEnabled: js });
  const pg = await ctx.newPage();
  pg.on('console', (m) => { if (m.type() === 'error') rapport.feil.push(`${w}px console: ${m.text()}`); });
  pg.on('pageerror', (e) => rapport.feil.push(`${w}px pageerror: ${e}`));
  await pg.goto(URL + query);
  if (js) await pg.waitForFunction(() => window.__studio && document.fonts.status === 'loaded');
  await pg.waitForTimeout(300);
  return pg;
}
const til = async (pg, y) => {
  await pg.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), y);
  await pg.waitForTimeout(140);
};
const maal = (pg) => pg.evaluate(() => {
  const de = document.documentElement;
  let minFont = 99;
  const utenfor = [];
  document.querySelectorAll('main h1, main h2, main h3, main p, main li, main a, main label, .reisekart a, .topp a, .topp button').forEach((el) => {
    if (!el.textContent.trim()) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    minFont = Math.min(minFont, parseFloat(cs.fontSize));
    if (r.left < -1 || r.right > de.clientWidth + 1) utenfor.push(el.tagName + ':' + el.textContent.trim().slice(0, 20));
  });
  return { overflow: de.scrollWidth - de.clientWidth, minFont, utenfor };
});

// ---------- 1) Bredder: overflow, skrift, skjermbilder av alle hold og overganger ----------
console.log('Layout og skjermbilder');
const STR = RASK ? [[390, 844], [1440, 900]] : [[320, 640], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1280, 600]];
for (const [w, h] of STR) {
  const pg = await side(w, h, { query: '?intro=0&idle=0' });
  const hold = await pg.evaluate(() => window.__studio.hold());
  let verst = 0, minFont = 99;
  const utenfor = new Set();
  const skudd = [390, 768, 1440].includes(w);
  for (let i = 0; i < hold.length; i++) {
    const mid = Math.max(0, (hold[i].a + hold[i].b) / 2);
    await til(pg, mid);
    const m = await maal(pg);
    verst = Math.max(verst, m.overflow); minFont = Math.min(minFont, m.minFont); m.utenfor.forEach((x) => utenfor.add(x));
    if (skudd) await pg.screenshot({ path: join(UT, `${w}-${String(i).padStart(2, '0')}a-${hold[i].id}.png`) });
    if (i < hold.length - 1) {
      for (const f of [0.5]) {
        await til(pg, hold[i].b + (hold[i + 1].a - hold[i].b) * f);
        const m2 = await maal(pg);
        verst = Math.max(verst, m2.overflow);
        if (skudd) await pg.screenshot({ path: join(UT, `${w}-${String(i).padStart(2, '0')}b-overgang-${hold[i].id}-${hold[i + 1].id}.png`) });
      }
    }
  }
  sjekk(`${w}×${h}: ingen horisontal overflow`, verst <= 0, `scrollWidth − clientWidth = ${verst}`);
  sjekk(`${w}×${h}: minste skriftstørrelse ≥ 12 px`, minFont >= 12, `${minFont} px`);
  sjekk(`${w}×${h}: ingen tekst utenfor siden`, utenfor.size === 0, [...utenfor].slice(0, 4).join('; '));
  await pg.context().close();
}

// 200 % zoom tilsvarer halv CSS-viewport på en 1440×900-skjerm.
{
  const pg = await side(720, 450, { query: '?intro=0&idle=0', skala: 2 });
  const hold = await pg.evaluate(() => window.__studio.hold());
  let verst = 0;
  for (const hh of hold) { await til(pg, (hh.a + hh.b) / 2); verst = Math.max(verst, (await maal(pg)).overflow); }
  await til(pg, 0);
  await pg.screenshot({ path: join(UT, 'zoom200-topp.png') });
  sjekk('200 % zoom (720×450 CSS-px): ingen horisontal overflow', verst <= 0, `${verst}`);
  await pg.context().close();
}

// ---------- 2) Determinisme ----------
console.log('Determinisme og rask scroll');
{
  const pg = await side(1440, 900, { query: '?intro=0' });
  const maks = await pg.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const ys = [0, 0.13, 0.27, 0.41, 0.58, 0.72, 0.86, 1].map((f) => Math.round(f * maks));
  const ref = {};
  for (const y of ys) ref[y] = await pg.evaluate((y) => window.__studio.hash(y), y);
  let ok = true;
  const rekke = [...ys, ...ys.slice().reverse(), ys[3], ys[7], ys[0], ys[5], ys[2]];
  for (const y of rekke) {
    await til(pg, y);
    const h = await pg.evaluate(() => window.__studio.hash());
    if (h !== ref[y]) ok = false;
  }
  sjekk('samme scrollposisjon gir samme hovedgeometri, frem og tilbake', ok);

  // Rask scroll: mange hopp uten pause, så stopp. Ingen fastlåsing, samme geometri.
  for (let k = 0; k < 40; k++) await pg.evaluate((y) => window.scrollTo(0, y), Math.round(Math.random() * maks));
  await til(pg, ys[4]);
  await pg.waitForTimeout(200);
  const etter = await pg.evaluate(() => [window.__studio.hash(), window.scrollY]);
  sjekk('rask scroll i begge retninger låser ikke siden', etter[0] === ref[ys[4]] && Math.abs(etter[1] - ys[4]) < 2, `y=${etter[1]}`);

  // Pikseltest med idle av: samme bilde etter en rundtur.
  await pg.evaluate(() => window.__studio.setIdle(false));
  // Bare scenen sammenlignes: skjul toppen og reisekartet som ligger over den.
  await pg.addStyleTag({ content: '.topp, .reisekart, .meny-knapp { visibility: hidden !important; }' });
  await til(pg, ys[3]); await pg.waitForTimeout(250);
  const a = await pg.locator('#scene').screenshot();
  await til(pg, ys[6]); await til(pg, ys[1]); await til(pg, ys[3]); await pg.waitForTimeout(250);
  const bb = await pg.locator('#scene').screenshot();
  sjekk('scenen er pikselidentisk etter rundtur (idle av)', Buffer.compare(a, bb) === 0);

  // Ny last midt på siden gir samme geometri som å ha scrollet dit.
  const ctx2 = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p2 = await ctx2.newPage();
  await p2.goto(URL + '?intro=0');
  await p2.waitForFunction(() => window.__studio && document.fonts.status === 'loaded');
  await p2.waitForTimeout(300);
  const fersk = await p2.evaluate((y) => window.__studio.hash(y), ys[5]);
  sjekk('fersk last gir samme geometri som scrollet tilstand', fersk === ref[ys[5]]);
  await ctx2.close();

  // Resize midt i en overgang: samme geometri som fersk last i ny størrelse.
  await pg.setViewportSize({ width: 1100, height: 800 });
  await pg.waitForTimeout(600);
  const hold = await pg.evaluate(() => window.__studio.hold());
  const ym = Math.round(hold[4].b + (hold[5].a - hold[4].b) * 0.4);
  await til(pg, ym);
  const hRes = await pg.evaluate(() => window.__studio.hash());
  const ctx3 = await b.newContext({ viewport: { width: 1100, height: 800 } });
  const p3 = await ctx3.newPage();
  await p3.goto(URL + '?intro=0');
  await p3.waitForFunction(() => window.__studio && document.fonts.status === 'loaded');
  await p3.waitForTimeout(300);
  const hFersk = await p3.evaluate((y) => window.__studio.hash(y), ym);
  sjekk('resize midt i overgang gir samme geometri som fersk last', hRes === hFersk);
  await ctx3.close();
  await pg.context().close();
}

// ---------- 3) Navigasjon, dypkoblinger, tilbake/frem ----------
console.log('Navigasjon');
{
  const pg = await side(1440, 900);
  const kap = ['studio', 'muligheter', 'kompetanse', 'prosjekter', 'samarbeid', 'kontakt'];
  let ok = true, aktivOk = true;
  for (const id of kap.slice(1)) {
    await pg.click(`.reisekart a[href="#${id}"]`);
    await pg.waitForFunction((id) => { const r = document.getElementById(id).getBoundingClientRect(); return Math.abs(r.top - 72) < 6 || (window.scrollY >= document.documentElement.scrollHeight - innerHeight - 2); }, id, { timeout: 8000 }).catch(() => { ok = false; });
    await pg.waitForTimeout(250);
    const cur = await pg.evaluate(() => document.querySelector('.reisekart a[aria-current]')?.getAttribute('href'));
    if (cur !== `#${id}`) aktivOk = false;
    if ((await pg.evaluate(() => location.hash)) !== `#${id}`) ok = false;
  }
  sjekk('reisekartet hopper til hvert kapittel og oppdaterer adressen', ok);
  sjekk('reisekartet viser aktivt kapittel (aria-current)', aktivOk);
  await pg.goBack(); await pg.waitForTimeout(900);
  const tilbake = await pg.evaluate(() => [location.hash, document.getElementById('samarbeid').getBoundingClientRect().top]);
  sjekk('nettleserens tilbake går til forrige kapittel', tilbake[0] === '#samarbeid' && Math.abs(tilbake[1] - 72) < 40, JSON.stringify(tilbake));
  await pg.goForward(); await pg.waitForTimeout(900);
  sjekk('nettleserens frem fungerer', (await pg.evaluate(() => location.hash)) === '#kontakt');
  await pg.click('.til-topp'); await pg.waitForTimeout(1500);
  sjekk('«Til toppen» går til toppen', (await pg.evaluate(() => window.scrollY)) < 5);
  await pg.click('.topp .knapp--liten'); await pg.waitForTimeout(1800);
  sjekk('kontaktknappen i toppen når kontakt uten å fullføre reisen', (await pg.evaluate(() => location.hash)) === '#kontakt');
  await pg.context().close();

  // Direkte adresse og refresh
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(URL + '#prosjekter');
  await p.waitForFunction(() => window.__studio && document.fonts.status === 'loaded');
  await p.waitForTimeout(600);
  const t1 = await p.evaluate(() => document.getElementById('prosjekter').getBoundingClientRect().top);
  await p.reload(); await p.waitForTimeout(900);
  const t2 = await p.evaluate(() => [document.getElementById('prosjekter').getBoundingClientRect().top, window.__studio.kapittel()]);
  sjekk('direkte adresse /#prosjekter lander på kapittelet, også etter refresh', Math.abs(t1 - 72) < 40 && Math.abs(t2[0] - 72) < 120 && t2[1] === 'prosjekter', `${t1.toFixed(0)} / ${t2[0].toFixed(0)} ${t2[1]}`);

  // Prosjektsider
  const slugs = await p.evaluate(() => Array.from(document.querySelectorAll('.prosjekt a.knapp')).map((a) => a.getAttribute('href')));
  let sideOk = true;
  for (const s of slugs) {
    const r = await p.goto(new globalThis.URL(s, URL).href);
    const h1 = await p.textContent('h1');
    const svg = await p.$('.detalj-fig svg');
    if (!r || r.status() !== 200 || !h1 || !svg) sideOk = false;
    await p.reload();
    if ((await p.textContent('h1')) !== h1) sideOk = false;
  }
  sjekk(`prosjektsidene har egne adresser og tåler refresh (${slugs.length})`, sideOk && slugs.length === 4, slugs.join(' '));
  await p.goto(new globalThis.URL(slugs[1], URL).href);
  await p.screenshot({ path: join(UT, 'prosjektside-1440.png'), fullPage: true });
  await p.click('a:has-text("Tilbake til prosjektene")');
  await p.waitForTimeout(900);
  sjekk('prosjektsiden lenker tilbake til prosjektkapittelet', (await p.evaluate(() => location.hash)) === '#prosjekter');
  await ctx.close();
}

// ---------- 4) Mobilmeny og tastatur ----------
console.log('Mobil og tastatur');
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  await pg.goto(URL + '?intro=0');
  await pg.waitForFunction(() => window.__studio && document.fonts.status === 'loaded');
  await pg.tap('#meny');
  const aapen = await pg.evaluate(() => [document.getElementById('meny').getAttribute('aria-expanded'), getComputedStyle(document.getElementById('reisekart')).display]);
  await pg.screenshot({ path: join(UT, '390-meny.png') });
  await pg.tap('.reisekart a[href="#samarbeid"]');
  await pg.waitForTimeout(1800);
  const etter = await pg.evaluate(() => [document.getElementById('meny').getAttribute('aria-expanded'), location.hash, document.querySelector('.meny-navn').textContent]);
  sjekk('mobilmenyen åpnes og lukkes, og lenken virker', aapen[0] === 'true' && aapen[1] !== 'none' && etter[0] === 'false' && etter[1] === '#samarbeid' && etter[2] === 'Samarbeid', JSON.stringify([aapen, etter]));
  // Touch-scroll: native, med passive lyttere
  const passiv = await pg.evaluate(() => {
    let blokkert = false;
    const e = new TouchEvent('touchmove', { cancelable: true, bubbles: true, touches: [] });
    window.dispatchEvent(e);
    blokkert = e.defaultPrevented;
    return !blokkert;
  });
  sjekk('berøring hindrer ikke native scroll (ingen preventDefault)', passiv);
  await ctx.close();

  const kb = await side(1440, 900);
  const sett = [];
  let skjult = 0, utenOmriss = 0;
  for (let i = 0; i < 70; i++) {
    await kb.keyboard.press('Tab');
    const info = await kb.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const synlig = cs.visibility !== 'hidden' && cs.display !== 'none' && r.width > 0 && r.height > 0 && !el.closest('[inert],[hidden]');
      return { tekst: (el.textContent || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 30), synlig, omriss: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 };
    });
    if (!info) continue;
    sett.push(info.tekst);
    if (!info.synlig) skjult++;
    if (!info.omriss) utenOmriss++;
  }
  sjekk('første Tab treffer «Hopp til innholdet»', sett[0]?.startsWith('Hopp til'), sett[0]);
  sjekk('tastaturfokus havner aldri i skjult innhold', skjult === 0, `${skjult} av ${sett.length}`);
  sjekk('synlig fokusmarkering på alle fokuserte elementer', utenOmriss === 0, `${utenOmriss} uten omriss`);
  const struktur = await kb.evaluate(() => ({ h1: document.querySelectorAll('h1').length, h2: document.querySelectorAll('main h2').length, nav: document.querySelectorAll('nav').length }));
  sjekk('én h1, seks kapitler med h2 og navigasjon', struktur.h1 === 1 && struktur.h2 === 5 && struktur.nav >= 1, JSON.stringify(struktur));
  await kb.context().close();
}

// ---------- 5) Redusert bevegelse, bryter og JS av ----------
console.log('Redusert bevegelse og uten JavaScript');
{
  const pg = await side(1440, 900, { rolig: true, query: '' });
  const st = await pg.evaluate(() => ({ modus: window.__studio.modus(), scene: getComputedStyle(document.getElementById('scene')).display, still: document.querySelectorAll('#stillbilde > g').length, h: document.documentElement.scrollHeight, glatt: getComputedStyle(document.documentElement).scrollBehavior }));
  sjekk('prefers-reduced-motion gir stille, komplett side med stillbilder', st.modus === 'stille' && st.scene === 'none' && st.still === 10 && st.glatt !== 'smooth', JSON.stringify(st));
  await pg.screenshot({ path: join(UT, 'stille-1440-hel.png'), fullPage: true });
  await pg.click('#bevegelse');
  await pg.waitForTimeout(400);
  const paa = await pg.evaluate(() => [window.__studio.modus(), localStorage.getItem('studio-bevegelse'), document.getElementById('bevegelse').getAttribute('aria-pressed')]);
  await pg.reload(); await pg.waitForTimeout(600);
  const husket = await pg.evaluate(() => window.__studio.modus());
  await pg.click('#bevegelse'); await pg.waitForTimeout(300);
  const av = await pg.evaluate(() => window.__studio.modus());
  sjekk('bryteren slår bevegelse på og av og huskes', paa[0] === 'bevegelse' && paa[2] === 'true' && husket === 'bevegelse' && av === 'stille', JSON.stringify([paa, husket, av]));
  await pg.context().close();

  const m = await side(390, 844, { rolig: true, query: '' });
  await m.screenshot({ path: join(UT, 'stille-390-hel.png'), fullPage: true });
  sjekk('stille visning 390 px uten overflow', (await maal(m)).overflow <= 0);
  await m.context().close();

  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const n = await side(w, h, { js: false, query: '' });
    const s = await n.evaluate(() => ({
      overskrifter: Array.from(document.querySelectorAll('h1, h2')).filter((e) => e.getBoundingClientRect().height > 0).length,
      prosjekter: document.querySelectorAll('.prosjekt').length,
      lenker: Array.from(document.querySelectorAll('.reisekart a')).filter((a) => a.getBoundingClientRect().height > 0).length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    await n.screenshot({ path: join(UT, `utenjs-${w}-hel.png`), fullPage: true });
    sjekk(`uten JavaScript (${w}px): alt innhold og alle kapittellenker synlige`, s.overskrifter === 6 && s.prosjekter === 4 && s.lenker >= 6 && s.overflow <= 0, JSON.stringify(s));
    await n.context().close();
  }
}

// ---------- 6) Kontaktskjema: ingen falske suksessmeldinger ----------
console.log('Kontakt');
{
  const pg = await side(1440, 900);
  const req = [];
  pg.on('request', (r) => { if (!r.url().startsWith(URL) || r.method() !== 'GET') req.push(r.method() + ' ' + r.url()); });
  await pg.click('.reisekart a[href="#kontakt"]'); await pg.waitForTimeout(1500);
  await pg.click('#skjema button[type=submit]');
  const tom = await pg.textContent('#skjema-status');
  await pg.fill('#f-navn', 'Test Testesen');
  await pg.fill('#f-epost', 'test@example.com');
  await pg.fill('#f-ide', 'En lampe formet som en by.');
  await pg.click('#skjema button[type=submit]');
  const fylt = await pg.textContent('#skjema-status');
  await pg.screenshot({ path: join(UT, '1440-kontakt-forhandsvisning.png') });
  sjekk('tomt skjema gir feilmelding og sier at ingenting er sendt', /Ingenting er sendt/.test(tom), tom.slice(0, 60));
  sjekk('utfylt skjema sier «Ikke sendt» og viser meldingen', /Ikke sendt/.test(fylt) && /lampe/.test(fylt) && !/sendt!|Takk/.test(fylt));
  sjekk('skjemaet gjør ingen nettverkskall', req.length === 0, req.join(' '));
  await pg.context().close();
}

// ---------- 7) Tilgjengelighet (axe) ----------
console.log('axe');
for (const [navn, opt] of [['bevegelse', {}], ['stille', { rolig: true, query: '' }]]) {
  const pg = await side(1440, 900, opt);
  const res = await new AxeBuilder({ page: pg }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  const alvorlige = res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  sjekk(`axe WCAG 2.2 AA (${navn}): ingen alvorlige brudd`, alvorlige.length === 0, alvorlige.map((v) => `${v.id}(${v.nodes.length})`).join(', '));
  await pg.context().close();
}
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const pg = await ctx.newPage();
  await pg.goto(URL + 'prosjekter/cityforge/');
  const res = await new AxeBuilder({ page: pg }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  const alvorlige = res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  sjekk('axe WCAG 2.2 AA (prosjektside): ingen alvorlige brudd', alvorlige.length === 0, alvorlige.map((v) => v.id).join(', '));
  await ctx.close();
}

// ---------- 8) Ytelse ----------
console.log('Ytelse');
async function ytelse(w, h, navn, struping = 1, query = '?intro=0') {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => {
    window.__dt = [];
    window.__lange = [];
    let sist = 0;
    const r = (t) => { if (sist) window.__dt.push(t - sist); sist = t; requestAnimationFrame(r); };
    requestAnimationFrame(r);
    try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lange.push(e.duration))).observe({ type: 'longtask', buffered: true }); } catch { /* */ }
  });
  await pg.goto(URL + query);
  await pg.waitForFunction(() => window.__studio && document.fonts.status === 'loaded');
  await pg.waitForTimeout(500);
  if (struping > 1) {
    const cdp = await ctx.newCDPSession(pg);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: struping });
  }
  await pg.evaluate(() => { window.__dt = []; window.__lange = []; });
  const maks = await pg.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const steg = 240;
  await pg.mouse.move(w / 2, h / 2);
  for (let i = 0; i < steg; i++) {
    await pg.mouse.wheel(0, maks / steg);
    await pg.waitForTimeout(16);
  }
  const s = await pg.evaluate(() => {
    const d = window.__dt.slice().sort((a, b) => a - b);
    const q = (p) => d[Math.min(d.length - 1, Math.floor(d.length * p))] ?? 0;
    return { bilder: d.length, snitt: d.reduce((a, b) => a + b, 0) / d.length, p50: q(0.5), p95: q(0.95), maks: d[d.length - 1], langeOppgaver: window.__lange.length, lengsteOppgave: Math.max(0, ...window.__lange), motor: window.__studio.stats() };
  });
  rapport.ytelse[navn] = s;
  console.log(`  ${navn}: p50 ${s.p50.toFixed(1)} ms · p95 ${s.p95.toFixed(1)} ms · snitt ${s.snitt.toFixed(1)} · lange oppgaver ${s.langeOppgaver} · render ${s.motor.motor.toFixed(2)} ms · ${s.motor.punkter} pkt`);
  await ctx.close();
}
await ytelse(1440, 900, '1440×900, auto-kvalitet');
await ytelse(1440, 900, '1440×900, q=0 (128 pkt + ekko)', 1, '?intro=0&q=0');
await ytelse(390, 844, '390×844, auto-kvalitet');
if (!RASK) await ytelse(390, 844, '390×844, 4× CPU-struping', 4);

sjekk('ingen konsollfeil', rapport.feil.length === 0, rapport.feil.slice(0, 3).join(' | '));
await b.close();
writeFileSync(join(HER, 'rapport.json'), JSON.stringify(rapport, null, 2));
const feil = rapport.sjekker.filter((s) => !s.ok).length;
console.log(`\n${rapport.sjekker.length - feil} av ${rapport.sjekker.length} sjekker ok.`);
process.exit(feil ? 1 : 0);
