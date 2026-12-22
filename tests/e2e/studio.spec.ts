import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const sider = [
  '/studio/',
  '/studio/prosjekter/',
  '/studio/tjenester/',
  '/studio/om/',
  '/studio/lab/',
  '/studio/kontakt/',
];

const utenOverflyt = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test.describe('Designporten Studio', () => {
  for (const sti of sider) {
    test(`${sti} har én h1, ingen tilgjengelighetsfeil og ingen horisontal rulling`, async ({ page }) => {
      await page.goto(sti);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('html')).toHaveAttribute('data-omrade', 'studio');
      // drafts stay out of search engines until Sivert's texts are in
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
      expect(await utenOverflyt(page)).toBe(true);
      const r = await new AxeBuilder({ page }).analyze();
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  }

  test('byttet ved logoen går mellom Print og Studio, også med tilbake og fram', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-omrade', 'print');
    const omrade = page.getByRole('navigation', { name: 'Område', exact: true });
    await expect(omrade).toBeVisible();
    await expect(omrade.getByRole('link', { name: 'Print' })).toHaveAttribute('aria-current', 'true');
    await omrade.getByRole('link', { name: 'Studio' }).click();
    await expect(page).toHaveURL(/\/studio\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Vi gir ideer form.');
    await expect(omrade.getByRole('link', { name: 'Studio' })).toHaveAttribute('aria-current', 'true');
    if (!isMobile) {
      await expect(
        page.getByRole('navigation', { name: 'Studio-meny' }).getByRole('link', { name: 'Tjenester' }),
      ).toBeVisible();
    }
    await omrade.getByRole('link', { name: 'Print' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('html')).toHaveAttribute('data-omrade', 'print');
    await page.goBack();
    await expect(page).toHaveURL(/\/studio\/$/);
    await expect(page.locator('html')).toHaveAttribute('data-omrade', 'studio');
    await page.goForward();
    await expect(page).toHaveURL(/\/$/);
    // nothing is left behind from the transition
    await expect(page.locator('.i-overgang')).toHaveCount(0);
  });

  for (const [fra, til, sti, adresse] of [
    ['Print', 'Studio', '/', /\/studio\/$/],
    ['Studio', 'Print', '/studio/', /:\d+\/$/],
  ] as const) {
    test(`riften fra ${fra} til ${til} kan hoppes over og etterlater ingenting`, async ({ page }) => {
      await page.goto(sti);
      const omrade = page.getByRole('navigation', { name: 'Område', exact: true });
      await omrade.getByRole('link', { name: til }).click();
      await expect(page).toHaveURL(adresse);
      await expect(page.locator('html > .rift-lerret')).toHaveCount(1);
      await page.keyboard.press('Shift');
      await expect(page.locator('.rift-lerret')).toHaveCount(0, { timeout: 1500 });
      expect(await page.evaluate(() => 'dpRift' in window)).toBe(false);
      // the page itself works straight away
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      // back and forward never replay it
      await page.goBack();
      await expect(page).not.toHaveURL(adresse);
      await page.goForward();
      await expect(page).toHaveURL(adresse);
      await expect(page.locator('.rift-lerret')).toHaveCount(0);
    });
  }

  test('med redusert bevegelse byttes siden uten rift', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (document.querySelector('.rift-lerret')) sessionStorage.setItem('rift', 'ja');
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'Område', exact: true })
      .getByRole('link', { name: 'Studio' })
      .click();
    await expect(page).toHaveURL(/\/studio\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('rift'))).toBeNull();
  });

  test('byttet kan brukes med tastatur og tåler dobbeltklikk', async ({ page, isMobile }) => {
    await page.goto('/studio/');
    const studio = page.getByRole('navigation', { name: 'Område', exact: true });
    await studio.getByRole('link', { name: 'Print' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/$/);
    if (isMobile) return;
    await studio.getByRole('link', { name: 'Studio' }).dblclick();
    await expect(page).toHaveURL(/\/studio\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('menyen på mobil har fortsatt byttet', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'bare mobil');
    await page.goto('/');
    await page.getByRole('button', { name: 'Meny' }).click();
    const omrade = page.getByRole('navigation', { name: 'Område, mobil' });
    await omrade.getByRole('link', { name: 'Studio' }).click();
    await expect(page).toHaveURL(/\/studio\/$/);
  });

  test('Studio-knappen har nok kontrast', async ({ page }) => {
    await page.goto('/studio/');
    // Studio orange (#e66b19) with dark text: white text on it would be 3.2:1
    const knapp = page.getByRole('link', { name: 'Fortell oss ideen din' });
    await expect(knapp).toHaveCSS('background-color', 'rgb(230, 107, 25)');
    const forhold = await knapp.evaluate((el) => {
      const lys = (farge: string) => {
        const [r, g, b] = farge.match(/[\d.]+/g)!.map((v) => {
          const c = Number(v) / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const stil = getComputedStyle(el);
      const [lysest, morkest] = [lys(stil.backgroundColor), lys(stil.color)].sort((x, y) => y - x);
      return (lysest! + 0.05) / (morkest! + 0.05);
    });
    expect(forhold).toBeGreaterThanOrEqual(4.5);
  });
});

test.describe('Studio-forsiden: motivet', () => {
  for (const bredde of [320, 390, 768, 1024, 1440]) {
    test(`ingen horisontal rulling ved ${bredde} px, heller ikke med krympet header`, async ({ page }) => {
      await page.setViewportSize({ width: bredde, height: 800 });
      for (const sti of ['/studio/', '/']) {
        await page.goto(sti);
        expect(await utenOverflyt(page)).toBe(true);
        await page.evaluate(() => scrollTo(0, 600));
        await expect(page.locator('[data-header]')).toHaveClass(/krympet/);
        expect(await utenOverflyt(page)).toBe(true);
        const rad = page.locator('.hd__rad');
        expect(await rad.evaluate((r) => r.scrollWidth <= r.clientWidth)).toBe(true);
      }
    });
  }

  test('hver del har sitt eget ferdige bilde, og innholdet står der uten JavaScript', async ({ browser }) => {
    const kontekst = await browser.newContext({ javaScriptEnabled: false });
    const page = await kontekst.newPage();
    await page.goto('/studio/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Vi gir ideer form.');
    for (const navn of [
      'Digitale opplevelser',
      'Verktøy som løser problemer',
      'Verdener du kan utforske',
      'Systemer som samarbeider',
      'Ideer får et uttrykk',
      'Fortell oss ideen din',
    ]) {
      await expect(page.getByRole('heading', { level: 2, name: navn })).toBeVisible();
    }
    // seven pictures in the flow, each a scene of its own
    const figurer = page.locator('[data-motiv="figur"]');
    await expect(figurer).toHaveCount(7);
    for (let i = 0; i < 7; i++) await expect(figurer.nth(i)).toBeVisible();
    await expect(page.locator('[data-motiv="scene"]')).toBeHidden();
    await expect(page.locator('#studio-skjema')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Alle prosjekter' })).toHaveAttribute(
      'href',
      /\/studio\/prosjekter\/$/,
    );
    await kontekst.close();
  });

  test('redusert bevegelse gir stillestående bilder', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/studio/');
    await expect(page.locator('[data-studio]')).not.toHaveClass(/st--motor/);
    const figur = page.locator('#programvare [data-motiv]');
    const for_ = await figur.locator('[data-el="ramme"]').getAttribute('d');
    await figur.scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(300);
    expect(await figur.locator('[data-el="ramme"]').getAttribute('d')).toBe(for_);
  });

  test('de samme elementene flytter seg mellom scenene med rullingen, og tilbake igjen', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'bred skjerm: ett bilde som blir stående');
    await page.goto('/studio/');
    await expect(page.locator('[data-studio]')).toHaveClass(/st--motor/);
    const ramme = page.locator('[data-motiv="scene"] [data-el="ramme"]');
    const portal = await ramme.getAttribute('d');
    await page.locator('#webdesign h2').scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('#webdesign')!.scrollIntoView({ block: 'center' }));
    await expect.poll(() => ramme.getAttribute('d')).not.toBe(portal);
    await expect(page.locator('[data-scene-lenke="1"]')).toHaveAttribute('aria-current', 'true');
    const vindu = await ramme.getAttribute('d');
    await page.evaluate(() => document.querySelector('#interaktiv-3d')!.scrollIntoView({ block: 'center' }));
    await expect.poll(() => ramme.getAttribute('d')).not.toBe(vindu);
    await page.evaluate(() => scrollTo(0, 0));
    await expect.poll(() => ramme.getAttribute('d')).toBe(portal);
  });

  test('på mobil formes bildet når det ruller inn', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'smal skjerm');
    await page.goto('/studio/');
    await expect(page.locator('[data-studio]')).not.toHaveClass(/st--motor/);
    const ramme = page.locator('#webdesign [data-motiv] [data-el="ramme"]');
    const ferdig = await ramme.getAttribute('d');
    await page.evaluate(() => {
      const r = document.querySelector('#webdesign [data-motiv]')!.getBoundingClientRect();
      scrollTo(0, scrollY + r.top - innerHeight * 0.85);
    });
    await expect.poll(() => ramme.getAttribute('d')).not.toBe(ferdig);
    await page.evaluate(() =>
      document.querySelector('#webdesign [data-motiv]')!.scrollIntoView({ block: 'start' }),
    );
    await expect.poll(() => ramme.getAttribute('d')).toBe(ferdig);
  });

  test('glideren under Programvare endrer figuren', async ({ page, isMobile }) => {
    await page.goto('/studio/');
    const glider = page.getByRole('slider', { name: 'Runding' });
    await glider.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('#programvare')!.scrollIntoView({ block: 'center' }));
    const bilde = isMobile ? '#programvare [data-motiv]' : '[data-motiv="scene"]';
    const figur = page.locator(`${bilde} [data-el="flate-a2"]`);
    await page.waitForTimeout(300);
    const rund = await figur.getAttribute('d');
    await glider.focus();
    await page.keyboard.press('Home');
    await expect.poll(() => figur.getAttribute('d')).not.toBe(rund);
  });

  test('ingen tegning i hvile', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { rafTeller: number };
      w.rafTeller = 0;
      const ekte = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (f) => {
        w.rafTeller++;
        return ekte(f);
      };
    });
    await page.goto('/studio/');
    await page.waitForTimeout(800);
    const for_ = await page.evaluate(() => (window as unknown as { rafTeller: number }).rafTeller);
    await page.waitForTimeout(1200);
    const etter = await page.evaluate(() => (window as unknown as { rafTeller: number }).rafTeller);
    expect(etter - for_).toBe(0);
  });

  test('kontaktskjemaet på forsiden kan fylles ut', async ({ page }) => {
    await page.goto('/studio/#kontakt');
    const skjema = page.locator('#studio-skjema');
    await expect(skjema).toBeVisible();
    await expect(skjema.getByRole('button', { name: 'Send meldingen' })).toBeVisible();
  });
});

test.describe('Studio-forsiden: tilbud, kalkulator og bevegelse', () => {
  test('viser de fire tilbudene, og eksemplene lenker til sider som finnes', async ({ page, request }) => {
    await page.goto('/studio/');
    const rader = page.locator('#tilbud [data-tilbud]');
    await expect(rader).toHaveCount(4);
    await expect(page.locator('#tilbud')).toContainText('CRM');
    const lenker = await page
      .locator('#tilbud a[href^="/"], #arbeider a[href^="/"]')
      .evaluateAll((a) => a.map((el) => (el as HTMLAnchorElement).getAttribute('href')!));
    expect(lenker.length).toBeGreaterThanOrEqual(5);
    for (const href of new Set(lenker)) {
      expect((await request.get(href)).status(), href).toBe(200);
    }
  });

  test('eksempelspillet kan spilles med mus og tastatur', async ({ page }) => {
    await page.goto('/studio/');
    const spill = page.locator('[data-spill]');
    const mal = spill.locator('[data-spill-mal]');
    await expect(mal).toBeDisabled();
    await spill.locator('[data-spill-start]').click();
    await expect(mal).toBeEnabled();
    await expect(mal).toBeFocused();
    await mal.click();
    await page.keyboard.press('Enter');
    await expect(spill.locator('[data-spill-teller]')).toContainText('2 treff');
    // the target stays inside the field
    const inne = await spill.evaluate((el) => {
      const b = el.querySelector('.spill__bane')!.getBoundingClientRect();
      const m = el.querySelector('[data-spill-mal]')!.getBoundingClientRect();
      return m.left >= b.left && m.right <= b.right && m.top >= b.top && m.bottom <= b.bottom;
    });
    expect(inne).toBe(true);
  });

  test('kalkulatoren viser «fra»-pris opp til 15 000 kr, sender resten til tilbud og fyller ut skjemaet', async ({
    page,
  }) => {
    await page.goto('/studio/');
    const kalk = page.locator('[data-kalk]');
    const sum = kalk.locator('[data-kalk-sum]');
    const send = kalk.locator('[data-kalk-send]');
    await expect(send).toBeDisabled();
    await expect(kalk.getByRole('checkbox')).toHaveCount(10);
    await expect(kalk.locator('.kalk__utkast')).toHaveCount(0);
    // no figure above 15 000 kr anywhere in the calculator
    const tall = (await kalk.innerText()).match(/\d[\d\s]*kr/g)!.map((x) => Number(x.replace(/\D/g, '')));
    expect(tall.sort((a, b) => a - b)).toEqual([10000, 15000]);

    const mini = kalk.getByRole('checkbox', { name: /Profiltilpasset minispill/ });
    const side = kalk.getByRole('checkbox', { name: /Profesjonell bedriftsnettside/ });
    await mini.check();
    await expect(sum).toHaveText(/^fra 10\s000 kr$/);
    await side.check();
    await expect(sum).toHaveText('Uforpliktende tilbud');
    await mini.uncheck();
    await expect(sum).toHaveText(/^fra 15\s000 kr$/);
    await kalk.getByRole('checkbox', { name: /Større læringsspill/ }).check();
    await expect(sum).toHaveText('Uforpliktende tilbud');

    const felt = page.locator('#studio-skjema-beskrivelse');
    await felt.fill('Vi er en liten kafé.');
    await send.click();
    await expect(felt).toBeFocused();
    await expect(felt).toHaveValue(
      /uforpliktende tilbud på:\n- Profesjonell bedriftsnettside\n- Større læringsspill/,
    );
    await expect(felt).not.toHaveValue(/\d kr/);
    await expect(felt).toHaveValue(/Vi er en liten kafé\.$/);
    // a second press does not repeat the lines
    await send.click();
    expect(((await felt.inputValue()).match(/uforpliktende tilbud på/g) ?? []).length).toBe(1);

    await side.uncheck();
    await kalk.getByRole('checkbox', { name: /Større læringsspill/ }).uncheck();
    await expect(send).toBeDisabled();
  });

  test('linjene driver med rullingen og står stille med redusert bevegelse', async ({ page, browser }) => {
    const driv = (p: Page) =>
      p.evaluate(() => {
        scrollTo(0, document.documentElement.scrollHeight);
        return new Promise<string>((ferdig) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() =>
              ferdig(getComputedStyle(document.querySelector('.linjer__svg > g')!).transform),
            ),
          ),
        );
      });
    await page.goto('/studio/');
    await expect(page.locator('.linjer')).toHaveAttribute('aria-hidden', 'true');
    expect(await driv(page)).not.toBe('none');

    const rolig = await browser.newContext({ reducedMotion: 'reduce' });
    const side = await rolig.newPage();
    await side.goto('/studio/');
    expect(await driv(side)).toBe('none');
    await rolig.close();
  });

  test('siden svarer på pekeren, og på et trykk', async ({ page, isMobile }) => {
    await page.goto('/studio/');
    const linjer = page.locator('.linjer');
    const ring = page.locator('[data-trykkring]');
    if (isMobile) {
      await page.touchscreen.tap(300, 200);
    } else {
      await page.mouse.move(1200, 150);
      await expect
        .poll(() => linjer.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--mx')))
        .not.toBe('');
      const knapp = page.locator('[data-magnet]').first();
      const b = (await knapp.boundingBox())!;
      await page.mouse.move(b.x + b.width + 30, b.y + b.height / 2);
      await expect.poll(() => knapp.evaluate((el) => (el as HTMLElement).style.translate)).not.toBe('');
      // a few pixels only, and the two buttons never touch
      const trekk = await knapp.evaluate((el) =>
        (el as HTMLElement).style.translate.split(' ').map(parseFloat),
      );
      expect(Math.hypot(trekk[0]!, trekk[1] ?? 0)).toBeLessThanOrEqual(6.1);
      const [en, to] = await page
        .locator('[data-magnet]')
        .evaluateAll((k) => k.map((el) => el.getBoundingClientRect().toJSON()));
      expect(en.right <= to.left || en.bottom <= to.top || to.right <= en.left).toBe(true);
      await page.mouse.move(5, 5);
      await expect.poll(() => knapp.evaluate((el) => (el as HTMLElement).style.translate)).toBe('');
      await page.mouse.click(600, 300);
    }
    await expect(ring).toHaveClass(/er-i-gang/);
    expect(await ring.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    await expect
      .poll(() => linjer.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--mx')))
      .not.toBe('');
  });

  test('med redusert bevegelse rører ingenting seg etter pekeren', async ({ browser }) => {
    const rolig = await browser.newContext({ reducedMotion: 'reduce' });
    const side = await rolig.newPage();
    await side.goto('/studio/');
    await side.mouse.move(400, 200);
    await side.mouse.click(400, 200);
    await side.waitForTimeout(200);
    expect(
      await side.locator('.linjer').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--mx')),
    ).toBe('');
    await expect(side.locator('[data-trykkring]')).not.toHaveClass(/er-i-gang/);
    await rolig.close();
  });

  test('slås redusert bevegelse på underveis, faller alt til ro', async ({ page, isMobile }) => {
    test.skip(isMobile, 'mus');
    await page.goto('/studio/');
    const knapp = page.locator('[data-magnet]').first();
    const b = (await knapp.boundingBox())!;
    await page.mouse.move(b.x + b.width + 30, b.y + b.height / 2);
    await expect.poll(() => knapp.evaluate((el) => (el as HTMLElement).style.translate)).not.toBe('');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => knapp.evaluate((el) => (el as HTMLElement).style.translate)).toBe('');
    await page.mouse.move(b.x + b.width + 20, b.y + b.height / 2);
    await page.waitForTimeout(150);
    expect(await knapp.evaluate((el) => (el as HTMLElement).style.translate)).toBe('');
    expect(
      await page.locator('.linjer').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--mx')),
    ).toBe('');
  });

  test('motivet står i dybde: fem ark i 3D som åpner seg mellom scenene, og ligger flatt med redusert bevegelse', async ({
    page,
    browser,
    isMobile,
  }) => {
    await page.goto('/studio/');
    const bilde = page
      .locator(isMobile ? '.st__hero [data-motiv], [data-motiv="figur"]' : '[data-motiv="scene"]')
      .first();
    await expect(bilde).toHaveClass(/er-dyp/);
    await expect(bilde.locator('svg')).toHaveCount(5);
    await expect(bilde.locator('path[data-el]')).toHaveCount(22);
    const z = () =>
      bilde.evaluate((el) =>
        [...el.querySelectorAll('svg')].map((s) => new DOMMatrix(getComputedStyle(s).transform).m43),
      );
    const hvile = await z();
    expect(hvile[0]!).toBeLessThan(0);
    expect(hvile[4]!).toBeGreaterThan(0);
    expect([...hvile].sort((a, b) => a - b)).toEqual(hvile);
    expect(await bilde.evaluate((el) => getComputedStyle(el).transformStyle)).toBe('preserve-3d');

    if (!isMobile) {
      // halfway between two scenes the sheets stand further apart, and gather again
      const y = await page.evaluate(() =>
        ['webdesign', 'programvare'].map((id) => {
          const r = document.getElementById(id)!.getBoundingClientRect();
          return scrollY + r.top + r.height / 2 - innerHeight * 0.52;
        }),
      );
      await page.evaluate((til) => scrollTo(0, til), (y[0]! + y[1]!) / 2);
      await expect.poll(async () => (await z())[4]!).toBeGreaterThan(hvile[4]! * 1.5);
      await page.evaluate((til) => scrollTo(0, til), y[1]!);
      await expect.poll(async () => Math.round((await z())[4]!)).toBe(Math.round(hvile[4]!));
    }

    const rolig = await browser.newContext({ reducedMotion: 'reduce' });
    const side = await rolig.newPage();
    await side.goto('/studio/');
    await side.waitForTimeout(300);
    await expect(side.locator('.er-dyp')).toHaveCount(0);
    await rolig.close();
  });
});

test.describe('Studio-forsiden: kapitler og tråd', () => {
  const NAVN = ['Studio', 'Kompetanse', 'Muligheter', 'Prosjekter', 'Samarbeid', 'Kontakt'];
  const ANKRE = ['studio', 'webdesign', 'tilbud', 'arbeider', 'pris', 'kontakt'];

  test('seks nummererte kapitler i rekkefølge, og skinnen lenker til dem, også uten JavaScript', async ({
    browser,
  }) => {
    const kontekst = await browser.newContext({ javaScriptEnabled: false });
    const side = await kontekst.newPage();
    await side.goto('/studio/');
    const merker = side.locator('[data-kapittelmerke]');
    await expect(merker).toHaveCount(6);
    const tekst = await merker.allTextContents();
    tekst.forEach((t, i) => {
      expect(t.replace(/\s+/g, '').toLowerCase()).toBe(`0${i + 1}${NAVN[i]!.toLowerCase()}`);
    });
    // the calculator (05) needs the script; the other five stand in order down the page
    const topper = await merker.evaluateAll((alle) =>
      alle.filter((m) => m.getClientRects().length > 0).map((m) => m.getBoundingClientRect().top + scrollY),
    );
    expect(topper).toHaveLength(5);
    expect([...topper].sort((a, b) => a - b)).toEqual(topper);

    const lenker = side.locator('[data-kapittellenke]');
    expect(await lenker.evaluateAll((alle) => alle.map((a) => a.getAttribute('href')))).toEqual(
      ANKRE.map((a) => `#${a}`),
    );
    for (const anker of ANKRE) await expect(side.locator(`#${anker}`)).toHaveCount(1);
    // every link that shows leads to a chapter that shows
    const dode = await lenker.evaluateAll((alle) =>
      alle
        .filter((a) => a.getClientRects().length > 0)
        .filter((a) => document.querySelector(a.getAttribute('href')!)!.getClientRects().length === 0)
        .map((a) => a.getAttribute('href')),
    );
    expect(dode).toEqual([]);
    // no thread and no counter without the script
    await expect(side.locator('[data-trad]')).toBeHidden();
    await expect(side.locator('[data-kapittelteller]')).toBeHidden();
    await kontekst.close();
  });

  test('skinnen og telleren følger kapittelet som står på skjermen', async ({ page, isMobile }) => {
    await page.goto('/studio/');
    const til = (id: string) =>
      page.evaluate((i) => {
        const r = document.getElementById(i)!.getBoundingClientRect();
        scrollTo(0, scrollY + r.top - 80);
      }, id);
    for (const [id, nr] of [
      ['studio', 1],
      ['tilbud', 3],
      ['pris', 5],
      ['kontakt', 6],
      ['programvare', 2],
    ] as const) {
      await til(id);
      if (isMobile) {
        await expect(page.locator('[data-kapittelteller]')).toHaveText(
          new RegExp(`^\\s*0${nr}\\s*/\\s*06\\s*$`),
        );
        await expect(page.locator('.st__skinne')).toBeHidden();
      } else {
        await expect(page.locator('[data-kapittellenke][aria-current="true"]')).toHaveAttribute(
          'data-kapittellenke',
          String(nr),
        );
        await expect(page.locator('[data-kapittelteller]')).toBeHidden();
      }
    }
    if (!isMobile) {
      // the dots are big enough to hit (WCAG 2.2: 24 px), and the name shows on keyboard focus
      const mal = await page
        .locator('[data-kapittellenke]')
        .evaluateAll((alle) =>
          alle.map((a) => Math.min(a.getBoundingClientRect().width, a.getBoundingClientRect().height)),
        );
      for (const m of mal) expect(m).toBeGreaterThanOrEqual(24);
      await page.locator('[data-kapittellenke="4"]').focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(page.locator('[data-kapittellenke="4"] .st__skinnenavn')).toHaveCSS('opacity', '1');
    }
  });

  test('tråden går gjennom alle kapittelmerkene, fylles med rullingen og står hel med redusert bevegelse', async ({
    page,
    browser,
  }) => {
    await page.goto('/studio/');
    const trad = page.locator('[data-trad]');
    await expect(trad).toHaveClass(/er-tegnet/);
    await expect(trad.locator('circle')).toHaveCount(6);
    const rest = () =>
      page.evaluate(() => {
        const l = document.querySelector<SVGPathElement>('[data-tradlinje]')!;
        return parseFloat(getComputedStyle(l).strokeDashoffset) / l.getTotalLength();
      });
    // every dot sits beside its chapter mark, inside the page
    const avstand = await page.evaluate(() => {
      const rot = document.querySelector('[data-studio]')!.getBoundingClientRect();
      const merker = [...document.querySelectorAll('[data-kapittelmerke]')].map((m) =>
        m.getBoundingClientRect(),
      );
      return [...document.querySelectorAll('[data-trad] circle')].map((c, i) => {
        const x = Number(c.getAttribute('cx'));
        const y = Number(c.getAttribute('cy'));
        const m = merker[i]!;
        return { x, dx: m.left - rot.left - x, dy: Math.abs(m.top - rot.top + m.height / 2 - y) };
      });
    });
    for (const a of avstand) {
      expect(a.x).toBeGreaterThan(0);
      expect(a.dx).toBeGreaterThan(0);
      expect(a.dx).toBeLessThanOrEqual(22);
      expect(a.dy).toBeLessThan(2);
    }

    const start = await rest();
    expect(start).toBeGreaterThan(0.8);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight / 2));
    await expect.poll(rest).toBeLessThan(start - 0.2);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(rest).toBeLessThan(0.02);
    await expect(trad.locator('circle.er-nadd')).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );

    const rolig = await browser.newContext({ reducedMotion: 'reduce' });
    const side = await rolig.newPage();
    await side.goto('/studio/');
    await expect(side.locator('[data-trad]')).toHaveClass(/er-tegnet/);
    expect(
      await side.evaluate(() =>
        parseFloat(getComputedStyle(document.querySelector('[data-tradlinje]')!).strokeDashoffset),
      ),
    ).toBe(0);
    await rolig.close();
  });
});

test.describe('Studio-forsiden: porteføljen (VectorFold)', () => {
  const NAVN = ['Sign Forge', 'Vectorium', 'Form Forge', 'Designporten.no', 'På vei'];

  test('uten 3D er porteføljen vanlig innhold: fem stopp med tekst og lenker som finnes', async ({
    page,
    request,
  }) => {
    // the test machine has no graphics card, so the page keeps the ordinary content
    await page.goto('/studio/');
    const vf = page.locator('[data-vectorfold]');
    await vf.scrollIntoViewIfNeeded();
    await expect(vf).not.toHaveClass(/er-3d/);
    const stopp = vf.locator('[data-vf-punkt]');
    await expect(stopp).toHaveCount(5);
    for (const [i, navn] of NAVN.entries()) {
      await expect(stopp.nth(i).getByRole('heading', { level: 3 })).toHaveText(navn);
      await expect(stopp.nth(i).getByRole('link')).toBeVisible();
    }
    for (const href of await stopp.locator('a').evaluateAll((a) => a.map((x) => x.getAttribute('href')!))) {
      expect((await request.get(href)).status(), href).toBe(200);
    }
    await expect(vf.locator('canvas')).toBeHidden();
    await expect(vf.getByText('Plassholder')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveClass(/vf-/);
    expect(await utenOverflyt(page)).toBe(true);
  });

  test('med 3D står ett stopp fram om gangen, knappene går til stoppene, og logoen til slutt lenker til kontaktskjemaet', async ({
    browser,
  }) => {
    // reduced motion: the journey rests only at the stops, so the test does not wait for movement
    const kontekst = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await kontekst.newPage();
    const feil: string[] = [];
    page.on('pageerror', (e) => feil.push(String(e)));
    await page.goto('/studio/?vectorfold=3d');
    await page.locator('#arbeider').scrollIntoViewIfNeeded();
    const vf = page.locator('[data-vectorfold]');
    await expect(vf).toHaveClass(/er-3d/, { timeout: 20_000 });
    const knapper = vf.getByRole('navigation', { name: 'Stopp i porteføljen' }).getByRole('button');
    await expect(knapper).toHaveCount(6);

    for (const i of [2, 0, 4]) {
      await knapper.nth(i).click();
      await expect(vf).toHaveAttribute('data-vf-steg', String(i));
      await expect(knapper.nth(i)).toHaveAttribute('aria-current', 'true');
      await expect(knapper.and(vf.locator('[aria-current]'))).toHaveCount(1);
      // the stop's own text is the only one that can be read and used
      const stopp = vf.locator('[data-vf-punkt]');
      await expect(stopp.nth(i)).toHaveClass(/er-fremme/);
      await expect(vf.locator('[data-vf-punkt].er-fremme')).toHaveCount(1);
      await expect(stopp.nth(i).getByRole('heading', { level: 3 })).toHaveText(NAVN[i]!);
      await expect(stopp.nth(i).getByRole('link')).toBeInViewport();
    }
    // the page is dark while the portfolio fills the screen
    await expect(page.locator('html')).toHaveClass(/vf-mork/);
    expect(await utenOverflyt(page)).toBe(true);

    await vf.getByRole('button', { name: 'Gå til Designporten', exact: true }).click();
    await expect(vf).toHaveAttribute('data-vf-steg', '5');
    await expect(vf.getByRole('img', { name: 'Designporten' })).toBeInViewport();
    await expect(vf.locator('[data-vf-punkt].er-fremme')).toHaveCount(0);
    const kontakt = vf.getByRole('link', { name: 'Ta kontakt.' });
    await expect(kontakt).toBeInViewport();
    await kontakt.click();
    await expect(page).toHaveURL(/#kontakt$/);
    await expect(page.locator('#kontakt')).toBeInViewport();
    await expect(page.locator('html')).not.toHaveClass(/vf-mork/);
    expect(await utenOverflyt(page)).toBe(true);
    expect(feil).toEqual([]);
    await kontekst.close();
  });
});
