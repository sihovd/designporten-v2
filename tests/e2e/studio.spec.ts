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
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Det som ikke finnes.');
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
    // lilla with white text, 5.6:1
    await expect(page.getByRole('link', { name: 'Fortell oss ideen din' })).toHaveCSS(
      'background-color',
      'rgb(132, 56, 237)',
    );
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
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Det som ikke finnes.');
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
    const figurer = page.locator('svg[data-motiv="figur"]');
    await expect(figurer).toHaveCount(7);
    for (let i = 0; i < 7; i++) await expect(figurer.nth(i)).toBeVisible();
    await expect(page.locator('svg[data-motiv="scene"]')).toBeHidden();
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
    const figur = page.locator('#programvare svg[data-motiv]');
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
    const ramme = page.locator('svg[data-motiv="scene"] [data-el="ramme"]');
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
    const ramme = page.locator('#webdesign svg[data-motiv] [data-el="ramme"]');
    const ferdig = await ramme.getAttribute('d');
    await page.evaluate(() => {
      const r = document.querySelector('#webdesign svg')!.getBoundingClientRect();
      scrollTo(0, scrollY + r.top - innerHeight * 0.85);
    });
    await expect.poll(() => ramme.getAttribute('d')).not.toBe(ferdig);
    await page.evaluate(() => document.querySelector('#webdesign svg')!.scrollIntoView({ block: 'start' }));
    await expect.poll(() => ramme.getAttribute('d')).toBe(ferdig);
  });

  test('glideren under Programvare endrer figuren', async ({ page, isMobile }) => {
    await page.goto('/studio/');
    const glider = page.getByRole('slider', { name: 'Runding' });
    await glider.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('#programvare')!.scrollIntoView({ block: 'center' }));
    const bilde = isMobile ? '#programvare svg[data-motiv]' : 'svg[data-motiv="scene"]';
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
