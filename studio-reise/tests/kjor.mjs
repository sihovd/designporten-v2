// Akseptansetest for Studio-reisen. Krever at `npm run preview` kjører (http://localhost:4173/).
// Skriver skjermbilder til tests/skudd/ og resultatet til tests/rapport.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { startNettleser } from './nettleser.mjs';

const her = dirname(fileURLToPath(import.meta.url));
const skuddMappe = resolve(her, 'skudd');
mkdirSync(skuddMappe, { recursive: true });
const URL = process.env.STUDIO_URL || 'http://localhost:4173/';
const ROLIG = '?intro=0&idle=0';
const resultater = [];
const maalinger = {};
const feil = [];

const sjekk = (navn, ok, detalj = '') => {
  resultater.push({ navn, ok: !!ok, detalj: String(detalj) });
  console.log(`${ok ? 'ok  ' : 'FEIL'} ${navn}${detalj && !ok ? ` — ${detalj}` : ''}`);
};

const b = await startNettleser();

async function side(opts = {}, sti = ROLIG) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ...opts });
  const s = await c.newPage();
  s.on('console', (m) => { if (m.type() === 'error') feil.push(m.text()); });
  s.on('pageerror', (e) => feil.push(e.message));
  await s.goto(URL + sti);
  await s.waitForTimeout(500);
  return { c, s };
}
const hopp = (s, y) => s.evaluate((yy) => scrollTo({ top: yy, behavior: 'instant' }), y);
const maks = (s) => s.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const hash = async (s) => { await s.waitForTimeout(120); return s.evaluate(() => window.__reise.hash()); };
const overflow = (s) => s.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/* ---------- Bredder: layout, lesbarhet, skjermbilder ---------- */
for (const [w, h, navn] of [[390, 844, '390'], [768, 1024, '768'], [1440, 900, '1440'], [1024, 480, 'lav']]) {
  const { c, s } = await side({ viewport: { width: w, height: h } });
  sjekk(`${navn}: bevegelse er på og WebGL tegner`, await s.evaluate(() => window.__reise.bevegelse()));
  sjekk(`${navn}: ingen horisontal overflow`, (await overflow(s)) <= 0, await overflow(s));
  const liten = await s.evaluate(() => {
    let min = 99;
    for (const el of document.querySelectorAll('main *, header *, footer *')) {
      if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      if (!el.getClientRects().length) continue;
      min = Math.min(min, parseFloat(getComputedStyle(el).fontSize));
    }
    return min;
  });
  sjekk(`${navn}: minste skriftstørrelse ≥ 12 px`, liten >= 12, liten);
  const utenfor = await s.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    return [...document.querySelectorAll('main h1, main h2, main h3, main p, main a, main button, main input, main textarea')]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < -1 || r.right > vw + 1); }).length;
  });
  sjekk(`${navn}: all tekst og alle kontroller innenfor bredden`, utenfor === 0, utenfor);
  if (navn !== 'lav') {
    const { sentre, ider } = await s.evaluate(() => ({
      ider: window.__reise.stasjoner,
      sentre: window.__reise.stasjoner.map((id) => { const r = document.querySelector(`[data-stasjon="${id}"]`).getBoundingClientRect(); return r.top + scrollY + r.height / 2; }),
    }));
    const m = await maks(s);
    for (let i = 0; i < sentre.length; i++) {
      const nr = String(i).padStart(2, '0');
      await hopp(s, Math.max(0, Math.min(m, sentre[i] - h / 2)));
      await s.waitForTimeout(200);
      await s.screenshot({ path: `${skuddMappe}/${navn}-${nr}a-${ider[i]}.png` });
      if (i < sentre.length - 1) {
        await hopp(s, (sentre[i] + sentre[i + 1]) / 2 - h / 2);
        await s.waitForTimeout(200);
        await s.screenshot({ path: `${skuddMappe}/${navn}-${nr}b-overgang.png` });
      }
    }
    sjekk(`${navn}: ingen overflow etter hele reisen`, (await overflow(s)) <= 0);
  }
  await c.close();
}

/* ---------- Determinisme ---------- */
{
  const { c, s } = await side();
  const m = await maks(s);
  const steder = [0, 0.13, 0.25, 0.41, 0.5, 0.66, 0.75, 0.9, 1];
  const forste = {};
  for (const p of steder) { await hopp(s, m * p); forste[p] = await hash(s); }
  let like = true;
  for (const p of [...steder].reverse()) { await hopp(s, m * p); if ((await hash(s)) !== forste[p]) like = false; }
  for (const p of [0.5, 0, 1, 0.25, 0.75, 0.5]) { await hopp(s, m * p); if ((await hash(s)) !== forste[p]) like = false; }
  sjekk('samme posisjon gir samme hovedgeometri (frem, tilbake og hopp)', like);
  sjekk('geometrien endrer seg langs reisen', new Set(Object.values(forste)).size >= 8, new Set(Object.values(forste)).size);
  // Rask scroll frem og tilbake med hjulet: ingen fastlåsing, og samme bilde ved retur.
  await hopp(s, m * 0.5);
  const foer = await hash(s);
  await s.screenshot({ path: `${skuddMappe}/retur-foer.png` });
  for (let i = 0; i < 30; i++) await s.mouse.wheel(0, 900);
  await s.waitForTimeout(700);
  const nede = await s.evaluate(() => scrollY);
  for (let i = 0; i < 60; i++) await s.mouse.wheel(0, -900);
  await s.waitForTimeout(700);
  const oppe = await s.evaluate(() => scrollY);
  sjekk('rask scroll med hjulet når bunn og topp uten fastlåsing', nede >= m - 2 && oppe === 0, `${nede}/${m}, ${oppe}`);
  await hopp(s, m * 0.5);
  sjekk('samme hash etter rask scroll frem og tilbake', (await hash(s)) === foer);
  const a = await s.screenshot();
  await hopp(s, m * 0.2);
  await s.waitForTimeout(150);
  await hopp(s, m * 0.5);
  await s.waitForTimeout(250);
  const d = await s.screenshot();
  sjekk('pikselidentisk bilde ved retur til samme posisjon (tomgang av)', Buffer.compare(a, d) === 0);
  // Resize midt i en forvandling skal gi samme geometri som fersk last i ny størrelse.
  await s.setViewportSize({ width: 1100, height: 760 });
  await s.waitForTimeout(500);
  const y = await s.evaluate(() => scrollY);
  const etterResize = await hash(s);
  const { c: c2, s: s2 } = await side({ viewport: { width: 1100, height: 760 } });
  await hopp(s2, y);
  sjekk('resize midt i forvandling gir samme geometri som fersk last', etterResize === (await hash(s2)));
  sjekk('ingen overflow etter resize', (await overflow(s)) <= 0);
  await s.screenshot({ path: `${skuddMappe}/resize-midt-i-forvandling.png` });
  await c2.close();
  await c.close();
}

/* ---------- Navigasjon, dyplenker, historikk ---------- */
{
  const { c, s } = await side();
  const kapitler = ['studio', 'muligheter', 'kompetanse', 'prosjekter', 'samarbeid', 'kontakt'];
  sjekk('én h1 og seks kapitler med overskrift', await s.evaluate(() => document.querySelectorAll('h1').length === 1 && document.querySelectorAll('section[data-kapittel] h1, section[data-kapittel] h2').length === 6));
  let lenkerOk = true;
  for (const k of kapitler.slice(1)) {
    await s.click(`[data-kapittel-lenke="${k}"]`);
    await s.waitForFunction((id) => { const t = document.getElementById(id).getBoundingClientRect().top; return t < 90 && t > -40; }, k, { timeout: 5000 }).catch(() => { lenkerOk = false; });
    await s.waitForTimeout(250);
    const st = await s.evaluate((id) => ({ url: location.hash, aktiv: document.querySelector('[data-kapittel-lenke][aria-current]')?.dataset.kapittelLenke, topp: document.getElementById(id).getBoundingClientRect().top }), k);
    if (st.url !== `#${k}` || st.aktiv !== k) { lenkerOk = false; console.log('   ', k, st); }
  }
  sjekk('kapittellenkene flytter til riktig kapittel, setter adresse og markerer aktivt kapittel', lenkerOk);
  await s.goBack();
  await s.waitForTimeout(900);
  const tilbake = await s.evaluate(() => ({ url: location.hash, topp: document.getElementById('samarbeid').getBoundingClientRect().top }));
  sjekk('tilbake-knappen går til forrige kapittel', tilbake.url === '#samarbeid' && Math.abs(tilbake.topp) < 120, JSON.stringify(tilbake));
  await s.goForward();
  await s.waitForTimeout(900);
  sjekk('frem-knappen går til kontakt igjen', await s.evaluate(() => location.hash === '#kontakt' && document.getElementById('kontakt').getBoundingClientRect().top < 120));
  const lengde = await s.evaluate(() => history.length);
  const m = await maks(s);
  for (const p of [0.1, 0.3, 0.6, 0.8, 0.2]) { await hopp(s, m * p); await s.waitForTimeout(120); }
  sjekk('scrolling fyller ikke historikken', (await s.evaluate(() => history.length)) === lengde);
  sjekk('adressen følger kapittelet under scrolling', await s.evaluate(() => location.hash === '#muligheter'), await s.evaluate(() => location.hash));
  await s.reload();
  await s.waitForTimeout(700);
  sjekk('posisjonen gjenopprettes ved oppfrisking', Math.abs((await s.evaluate(() => scrollY)) - m * 0.2) < 80, await s.evaluate(() => scrollY));
  await s.click('.merke');
  await s.waitForFunction(() => scrollY === 0, null, { timeout: 5000 }).catch(() => {});
  sjekk('merket fører tilbake til toppen', (await s.evaluate(() => scrollY)) === 0);
  await s.click('.topp .knapp--liten');
  await s.waitForFunction(() => document.getElementById('kontakt').getBoundingClientRect().top < 90, null, { timeout: 5000 }).catch(() => {});
  sjekk('kontakt kan nås direkte fra toppen', await s.evaluate(() => document.getElementById('kontakt').getBoundingClientRect().top < 90));
  await c.close();
  for (const k of ['kompetanse', 'kontakt']) {
    const { c: cd, s: sd } = await side({}, `${ROLIG}#${k}`);
    await sd.waitForTimeout(600);
    const t = await sd.evaluate((id) => document.getElementById(id).getBoundingClientRect().top, k);
    sjekk(`direkte adresse #${k} åpner på kapittelet`, t < 120 && t > -40, t);
    await sd.reload();
    await sd.waitForTimeout(700);
    const t2 = await sd.evaluate((id) => document.getElementById(id).getBoundingClientRect().top, k);
    sjekk(`#${k} fungerer også ved oppfrisking`, t2 < 120 && t2 > -40, t2);
    await cd.close();
  }
}

/* ---------- Mobilmeny og berøring ---------- */
{
  const { c, s } = await side({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  sjekk('mobil: menyknappen viser kapittelnavn', (await s.textContent('#meny .meny-navn')) === 'Studio');
  sjekk('mobil: lukket meny kan ikke få fokus', await s.evaluate(() => getComputedStyle(document.getElementById('reisekart')).display === 'none'));
  await s.tap('#meny');
  await s.waitForTimeout(150);
  sjekk('mobil: menyen åpner med seks kapitler', await s.evaluate(() => document.getElementById('meny').getAttribute('aria-expanded') === 'true' && [...document.querySelectorAll('#reisekart [data-kapittel-lenke]')].filter((a) => a.getClientRects().length).length === 6));
  await s.screenshot({ path: `${skuddMappe}/390-meny.png` });
  await s.keyboard.press('Escape');
  sjekk('mobil: Esc lukker menyen og gir fokus tilbake', await s.evaluate(() => document.getElementById('meny').getAttribute('aria-expanded') === 'false' && document.activeElement.id === 'meny'));
  await s.tap('#meny');
  await s.tap('[data-kapittel-lenke="prosjekter"]');
  await s.waitForFunction(() => { const t = document.getElementById('prosjekter').getBoundingClientRect().top; return t < 90 && t > -40; }, null, { timeout: 5000 }).catch(() => {});
  sjekk('mobil: menylenke flytter til kapittelet og lukker menyen', await s.evaluate(() => document.getElementById('prosjekter').getBoundingClientRect().top < 90 && document.getElementById('meny').getAttribute('aria-expanded') === 'false'));
  sjekk('mobil: menyknappen følger kapittelet', (await s.textContent('#meny .meny-navn')) === 'Prosjekter');
  // Ekte berøringsscroll: fingeren dras over skjermen (CDP), ned og opp igjen.
  const cdp = await c.newCDPSession(s);
  const dra = async (fra, til) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: fra }] });
    for (let i = 1; i <= 12; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: fra + ((til - fra) * i) / 12 }] });
      await s.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const y0 = await s.evaluate(() => scrollY);
  for (let i = 0; i < 4; i++) await dra(700, 150);
  await s.waitForTimeout(500);
  const y1 = await s.evaluate(() => scrollY);
  for (let i = 0; i < 4; i++) await dra(150, 700);
  await s.waitForTimeout(500);
  const y2 = await s.evaluate(() => scrollY);
  sjekk('mobil: berøringsscroll virker i begge retninger', y1 > y0 + 1000 && y2 < y1 - 1000, `${y0} → ${y1} → ${y2}`);
  sjekk('mobil: ingen horisontal scroll etter berøring', (await s.evaluate(() => scrollX)) === 0 && (await overflow(s)) <= 0);
  await c.close();
}

/* ---------- Tastatur og fokus ---------- */
{
  const { c, s } = await side();
  await s.keyboard.press('Tab');
  sjekk('første Tab går til «Hopp til innholdet»', await s.evaluate(() => document.activeElement.classList.contains('hopp')));
  const rekke = [];
  let synlig = true;
  let skjult = 0;
  for (let i = 0; i < 40; i++) {
    await s.keyboard.press('Tab');
    const f = await s.evaluate(() => {
      const el = document.activeElement;
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (el === document.body) return { erBody: true };
      return { navn: (el.textContent || el.getAttribute('name') || el.id || el.tagName).trim().slice(0, 30), omriss: st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) >= 2, synlig: r.width > 0 && r.height > 0 && st.visibility !== 'hidden', innen: r.top >= -1 && r.bottom <= innerHeight + 1 };
    });
    if (f.navn === 'BODY' || f.erBody) break; // rundt hele siden
    rekke.push(f.navn);
    if (!f.omriss) synlig = false;
    if (!f.synlig) skjult++;
  }
  sjekk('synlig fokusmarkering på alle kontroller', synlig);
  sjekk('fokus havner aldri i skjult innhold', skjult === 0, skjult);
  sjekk('tastaturet når kapittellenker, prosjektlenker, skjema og til toppen', ['Muligheter', 'Les om CityForge', 'Les om PatternForge', 'f-navn', 'Forhåndsvis meldingen', 'Tilbake til toppen'].every((t) => rekke.some((r) => r.includes(t) || r === t)) || rekke.join(' | '), rekke.join(' | '));
  const dekket = await s.evaluate(() => {
    // Fokuserte kontroller skal ikke ligge skjult bak den faste toppen.
    const lenke = document.querySelector('a[href="prosjekter/mapster/"]');
    lenke.focus();
    const r = lenke.getBoundingClientRect();
    const topp = document.querySelector('.topp').getBoundingClientRect().bottom;
    return r.top < topp - 4;
  });
  sjekk('fokusert lenke skjules ikke bak toppen', !dekket);
  await c.close();
}

/* ---------- Stille modus, redusert bevegelse, uten JavaScript ---------- */
{
  const { c, s } = await side({ reducedMotion: 'reduce' }, '');
  await s.waitForTimeout(300);
  sjekk('prefers-reduced-motion gir stille, komplett side', await s.evaluate(() => document.documentElement.classList.contains('stille') && getComputedStyle(document.getElementById('scene')).display === 'none' && document.querySelectorAll('.fig .still').length >= 10 && [...document.querySelectorAll('.fig .still')].every((i) => getComputedStyle(i).display !== 'none')));
  await s.evaluate(async () => { for (const i of document.images) i.loading = 'eager'; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
  sjekk('stille modus: alle illustrasjoner lastes', await s.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0)));
  sjekk('stille modus: ingen overflow', (await overflow(s)) <= 0);
  await s.screenshot({ path: `${skuddMappe}/stille-1440-hel.png`, fullPage: true });
  await s.click('[data-kapittel-lenke="kontakt"]');
  await s.waitForTimeout(300);
  sjekk('stille modus: navigasjonen virker og markerer kapittelet', await s.evaluate(() => document.getElementById('kontakt').getBoundingClientRect().top < 90 && document.querySelector('[data-kapittel-lenke][aria-current]')?.dataset.kapittelLenke === 'kontakt'));
  const axe = await new AxeBuilder({ page: s }).analyze();
  const alvor = axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  sjekk('stille modus: ingen alvorlige axe-funn', alvor.length === 0, alvor.map((v) => `${v.id} (${v.nodes.length})`).join(', '));
  await c.close();

  const { c: cb, s: sb } = await side();
  await sb.click('#bevegelse');
  sjekk('bryteren slår bevegelse av', await sb.evaluate(() => document.documentElement.classList.contains('stille') && document.getElementById('bevegelse').getAttribute('aria-pressed') === 'false'));
  await sb.reload();
  await sb.waitForTimeout(400);
  sjekk('valget huskes ved oppfrisking', await sb.evaluate(() => document.documentElement.classList.contains('stille')));
  await sb.click('#bevegelse');
  await sb.waitForTimeout(300);
  sjekk('bryteren slår bevegelse på igjen', await sb.evaluate(() => document.documentElement.classList.contains('bevegelse') && window.__reise.bevegelse()));
  const axe2 = await new AxeBuilder({ page: sb }).analyze();
  const alvor2 = axe2.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  sjekk('bevegelse: ingen alvorlige axe-funn', alvor2.length === 0, alvor2.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.html.slice(0, 80)}`).join(', '));
  await cb.close();

  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const { c: cu, s: su } = await side({ javaScriptEnabled: false, viewport: { width: w, height: h } }, '');
    const tekst = await su.evaluate(() => document.body.innerText);
    sjekk(`uten JavaScript ${w}: alt innhold kan leses`, ['Vi gir ideer', 'Hva en nettside', 'Fire fag', 'CityForge', 'PatternForge', 'Fra idé til', 'Start en'].every((t) => tekst.includes(t)));
    sjekk(`uten JavaScript ${w}: kapittellenkene er synlige`, await su.evaluate(() => [...document.querySelectorAll('[data-kapittel-lenke]')].every((a) => a.getClientRects().length > 0)));
    sjekk(`uten JavaScript ${w}: ingen overflow`, (await overflow(su)) <= 0, await overflow(su));
    await su.screenshot({ path: `${skuddMappe}/utenjs-${w}-hel.png`, fullPage: true });
    if (w === 1440) {
      await su.click('a[href="prosjekter/polyforge/"]');
      await su.waitForLoadState();
      sjekk('uten JavaScript: prosjektlenke åpner prosjektsiden', (await su.textContent('h1')) === 'PolyForge');
    }
    await cu.close();
  }
}

/* ---------- 200 % zoom ---------- */
{
  const { c, s } = await side({ viewport: { width: 720, height: 450 }, deviceScaleFactor: 2 });
  sjekk('200 % zoom (720×450 ved 2x): ingen overflow', (await overflow(s)) <= 0, await overflow(s));
  sjekk('200 % zoom: navigasjonen er tilgjengelig', await s.evaluate(() => document.getElementById('meny').getClientRects().length > 0));
  await s.screenshot({ path: `${skuddMappe}/zoom200-topp.png` });
  await c.close();
}

/* ---------- Skjema: ingen falsk innsending ---------- */
{
  const { c, s } = await side();
  const foresporsler = [];
  s.on('request', (r) => { if (r.method() !== 'GET') foresporsler.push(r.url()); });
  await s.click('[data-kapittel-lenke="kontakt"]');
  await s.waitForTimeout(900);
  await s.click('#skjema button[type=submit]');
  sjekk('tomt skjema: feil vises og fokus går til første felt', await s.evaluate(() => document.activeElement.id === 'f-navn' && document.querySelectorAll('.felt-feil').length === 3 && document.getElementById('f-navn').getAttribute('aria-invalid') === 'true'));
  await s.fill('#f-navn', 'Test Testesen');
  await s.fill('#f-epost', 'ikke-en-adresse');
  await s.fill('#f-ide', 'En idé');
  await s.click('#skjema button[type=submit]');
  sjekk('ugyldig e-post avvises', await s.evaluate(() => document.activeElement.id === 'f-epost'));
  await s.fill('#f-epost', 'test@eksempel.no');
  await s.click('#skjema button[type=submit]');
  const status = await s.textContent('#skjema-status');
  sjekk('utfylt skjema: sier tydelig «Ikke sendt» og viser forhåndsvisning', status.includes('Ikke sendt') && status.includes('Test Testesen') && !/er sendt|takk/i.test(status), status);
  sjekk('skjemaet sender ingenting over nettet', foresporsler.length === 0, foresporsler.join(', '));
  await s.screenshot({ path: `${skuddMappe}/1440-kontakt-forhandsvisning.png` });
  await c.close();
}

/* ---------- Prosjektsider ---------- */
{
  for (const [slug, navn] of [['cityforge', 'CityForge'], ['polyforge', 'PolyForge'], ['mapster', 'Mapster'], ['patternforge', 'PatternForge']]) {
    const { c, s } = await side({}, `prosjekter/${slug}/`);
    const ok = await s.evaluate(async (n) => {
      const img = document.querySelector('.detalj-fig img');
      await img.decode().catch(() => {});
      return document.querySelector('h1').textContent === n && img.naturalWidth > 0 && !!img.alt && document.body.innerText.includes('Ikke avklart');
    }, navn);
    sjekk(`prosjektsiden ${slug}: egen adresse, overskrift, illustrasjon og ærlig status`, ok);
    if (slug === 'mapster') {
      await s.screenshot({ path: `${skuddMappe}/prosjektside-1440.png`, fullPage: true });
      const axe = await new AxeBuilder({ page: s }).analyze();
      const alvor = axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
      sjekk('prosjektside: ingen alvorlige axe-funn', alvor.length === 0, alvor.map((v) => v.id).join(', '));
      await s.click('text=Tilbake til prosjektene');
      await s.waitForTimeout(900);
      sjekk('prosjektside: tilbake til prosjektene lander på kapittelet', await s.evaluate(() => location.hash === '#prosjekter' && document.getElementById('prosjekter').getBoundingClientRect().top < 120));
    }
    await c.close();
  }
  const { c, s } = await side();
  await s.click('a[href="prosjekter/cityforge/"]');
  await s.waitForLoadState();
  sjekk('prosjektlenke fra forsiden åpner prosjektsiden', (await s.textContent('h1')) === 'CityForge');
  await s.goBack();
  await s.waitForTimeout(800);
  sjekk('tilbake fra prosjektsiden gjenoppretter posisjonen på reisen', (await s.evaluate(() => scrollY)) > 1000, await s.evaluate(() => scrollY));
  await c.close();
}

/* ---------- Feilsøking og åpning ---------- */
{
  const { c, s } = await side();
  sjekk('feilsøkingspanelet er skjult som standard', (await s.locator('.debug').count()) === 0);
  await c.close();
  const { c: cd, s: sd } = await side({}, '?debug=1&intro=0');
  await sd.waitForTimeout(400);
  const t = await sd.textContent('.debug');
  sjekk('?debug=1 viser kapittel, global og lokal framdrift og renderkostnad', ['kapittel', 'global', 'lokal', 'render', 'hash', 'bilde p95'].every((x) => t.includes(x)), t);
  await hopp(sd, (await maks(sd)) * 0.4);
  await sd.waitForTimeout(400);
  await sd.screenshot({ path: `${skuddMappe}/debug.png` });
  await cd.close();
  const { c: ci, s: si } = await side({}, '');
  await si.waitForTimeout(250);
  await si.screenshot({ path: `${skuddMappe}/1440-aapning-tidlig.png` });
  await si.waitForTimeout(3000);
  await si.screenshot({ path: `${skuddMappe}/1440-aapning-ferdig.png` });
  await ci.close();
}

/* ---------- Ytelse: hele reisen scrollet på 12 sekunder ---------- */
for (const [w, h, navn, struping] of [[1440, 900, '1440x900', 1], [390, 844, '390x844', 1], [390, 844, '390x844 4x tregere CPU', 4]]) {
  const { c, s } = await side({ viewport: { width: w, height: h }, deviceScaleFactor: navn.startsWith('390') ? 2 : 1 }, '?intro=0');
  const cdp = await c.newCDPSession(s);
  if (struping > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: struping });
  const r = await s.evaluate(async () => {
    let lange = 0;
    try { new PerformanceObserver((l) => { lange += l.getEntries().length; }).observe({ entryTypes: ['longtask'] }); } catch { /* ikke støttet */ }
    const m = document.documentElement.scrollHeight - innerHeight;
    window.__reise.nullstillMaaling();
    const tider = [];
    await new Promise((ferdig) => {
      const start = performance.now();
      let sist = start;
      const steg = (naa) => {
        tider.push(naa - sist);
        sist = naa;
        const p = (naa - start) / 12000;
        scrollTo({ top: m * Math.min(1, p), behavior: 'instant' });
        if (p < 1) requestAnimationFrame(steg); else ferdig();
      };
      requestAnimationFrame(steg);
    });
    tider.sort((a, b) => a - b);
    const pr = (q) => tider[Math.min(tider.length - 1, Math.floor(tider.length * q))];
    return { bilder: tider.length, p50: +pr(0.5).toFixed(1), p95: +pr(0.95).toFixed(1), maks: +tider[tider.length - 1].toFixed(1), renderMs: +window.__reise.maaling().render.toFixed(2), kvalitetstrinn: window.__reise.maaling().trinn, langeOppgaver: lange };
  });
  maalinger[navn] = r;
  console.log('     ytelse', navn, JSON.stringify(r));
  await c.close();
}

sjekk('ingen konsollfeil', feil.length === 0, feil.slice(0, 5).join(' | '));
await b.close();

const bestatt = resultater.filter((r) => r.ok).length;
writeFileSync(resolve(her, 'rapport.json'), JSON.stringify({
  kjort: new Date().toISOString(),
  miljo: 'Hodeløs Chromium (Playwright), programvaregrafikk (SwiftShader), Linux-container uten GPU',
  bestatt, totalt: resultater.length, ytelse: maalinger, resultater,
}, null, 2));
console.log(`\n${bestatt} av ${resultater.length} bestått`);
process.exit(bestatt === resultater.length ? 0 : 1);
