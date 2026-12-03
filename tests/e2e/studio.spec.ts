import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const sider = [
  '/studio/',
  '/studio/prosjekter/',
  '/studio/tjenester/',
  '/studio/om/',
  '/studio/lab/',
  '/studio/kontakt/',
];

test.describe('Designporten Studio', () => {
  for (const sti of sider) {
    test(`${sti} har én h1, ingen tilgjengelighetsfeil og ingen horisontal rulling`, async ({ page }) => {
      await page.goto(sti);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('html')).toHaveAttribute('data-omrade', 'studio');
      // drafts stay out of search engines until Sivert's texts are in
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const r = await new AxeBuilder({ page }).analyze();
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  }

  test('byttet går mellom Print og Studio, og menyen følger området', async ({ page, isMobile }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-omrade', 'print');
    if (isMobile) {
      await page.getByRole('button', { name: 'Meny' }).click();
      const omrade = page.getByRole('navigation', { name: 'Område, mobil' });
      await expect(omrade.getByRole('link', { name: 'Print' })).toHaveAttribute('aria-current', 'true');
      await omrade.getByRole('link', { name: 'Studio' }).click();
    } else {
      const omrade = page.getByRole('navigation', { name: 'Område', exact: true });
      await expect(omrade.getByRole('link', { name: 'Print' })).toHaveAttribute('aria-current', 'true');
      await omrade.getByRole('link', { name: 'Studio' }).click();
    }
    await expect(page).toHaveURL(/\/studio\/$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Digitale opplevelser med sjel' }),
    ).toBeVisible();
    if (!isMobile) {
      const meny = page.getByRole('navigation', { name: 'Studio-meny' });
      await expect(meny.getByRole('link', { name: 'Tjenester' })).toBeVisible();
      await page
        .getByRole('navigation', { name: 'Område', exact: true })
        .getByRole('link', { name: 'Print' })
        .click();
      await expect(page).toHaveURL(/\/$/);
      await expect(
        page.getByRole('navigation', { name: 'Hovedmeny' }).getByRole('link', { name: 'Vårt utvalg' }),
      ).toBeVisible();
    }
  });

  test('Studio-knappen har nok kontrast', async ({ page }) => {
    await page.goto('/studio/');
    const knapp = page.getByRole('link', { name: 'Se prosjektene' });
    await expect(knapp).toHaveCSS('background-color', 'rgb(184, 75, 13)');
  });
});
