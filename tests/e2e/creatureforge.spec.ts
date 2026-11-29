import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** The check chip has a result for the current figure. */
async function ferdig(page: Page) {
  await expect(page.locator('.cf-status')).toBeVisible({ timeout: 40_000 });
  await expect(page.locator('.cf-status')).not.toContainText('Kontrollerer', { timeout: 40_000 });
}

/** Properties: the sheet below 1024 px, the fixed panel above. */
async function lukkEgenskaper(page: Page) {
  const ark = page.locator('.arkvelger').getByRole('button', { name: 'Egenskaper' });
  if ((await ark.isVisible()) && (await ark.getAttribute('aria-pressed')) === 'true') await ark.click();
}
async function apneEgenskaper(page: Page) {
  const ark = page.locator('.arkvelger').getByRole('button', { name: 'Egenskaper' });
  if ((await ark.isVisible()) && (await ark.getAttribute('aria-pressed')) !== 'true') await ark.click();
}

const kort = (page: Page, navn: string) => page.locator('.cf-kort', { hasText: navn });

async function fest(page: Page, fane: string, modul: string, ledd: string) {
  await page.getByRole('tab', { name: fane }).click();
  await kort(page, modul).click();
  await page
    .getByRole('group', { name: /^Fest / })
    .getByRole('button', { name: ledd })
    .click();
  await ferdig(page);
  await lukkEgenskaper(page);
}

/** Head, shoulder with two legs, body, tail. */
async function liteDyr(page: Page) {
  await kort(page, 'Dragehode').click();
  await ferdig(page);
  await lukkEgenskaper(page);
  await fest(page, 'Kropp', 'Skulderledd', 'Nakken på dragehode');
  await fest(page, 'Lemmer', 'Bein', 'Venstre side på skulderledd');
  await fest(page, 'Lemmer', 'Bein', 'Høyre side på skulderledd');
  await fest(page, 'Hale', 'Haleledd', 'Baksiden på skulderledd');
}

test.describe('Creature Forge', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/skaperverksted/creatureforge/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(kort(page, 'Dragehode')).toBeVisible({ timeout: 20_000 });
  });

  test('bygger et lite dyr av moduler som klikkes på lysende ledd', async ({ page }) => {
    await expect(page.getByText('Prototype: leddene er ikke testprintet')).toBeVisible();
    await expect(page.getByText('Start med et hode: velg et i brettet.')).toBeVisible();
    await liteDyr(page);
    await expect(page.locator('.cf-status')).toContainText('Klar til print');
    await expect(page.locator('.cf-status')).toContainText('Ikke fysisk testet');
    // a tail tip fits only the free tail joint, shown as one glowing joint
    await page.getByRole('tab', { name: 'Hale' }).click();
    await kort(page, 'Halespiss').click();
    await expect(page.locator('.cf-mal')).toHaveCount(1);
    await page.locator('.cf-mal').click();
    await ferdig(page);
    await page.getByRole('button', { name: 'Angre' }).click();
    await ferdig(page);
    await apneEgenskaper(page);
    await page.locator('.cf-status').click();
    await apneEgenskaper(page);
    await expect(page.locator('.cf-liste li')).toHaveCount(5);
  });

  test('dra en modul til et lysende ledd', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Dra med mus; på berøring brukes listen');
    await kort(page, 'Rundt hode').click();
    await ferdig(page);
    await lukkEgenskaper(page);
    await page.getByRole('tab', { name: 'Kropp' }).click();
    const k = (await kort(page, 'Kroppsledd').boundingBox())!;
    await page.mouse.move(k.x + k.width / 2, k.y + k.height / 2);
    await page.mouse.down();
    await page.mouse.move(k.x + 60, k.y - 80, { steps: 5 });
    const mal = (await page.locator('.cf-mal').first().boundingBox())!;
    await page.mouse.move(mal.x + mal.width / 2 + 6, mal.y + mal.height / 2 + 6, { steps: 6 });
    await expect(page.locator('.cf-mal.aktiv')).toHaveCount(1);
    await expect(page.locator('.cf-hjelpelinje[role=status]')).toContainText(
      'Slipp for å feste kroppsledd på nakken på rundt hode',
    );
    await page.mouse.up();
    await ferdig(page);
    await apneEgenskaper(page);
    await expect(page.getByRole('heading', { name: 'Kroppsledd' })).toBeVisible();
  });

  test('et valgt ledd vris innenfor det som er målt, og vrikk viser bevegelsen', async ({ page }) => {
    await liteDyr(page);
    await apneEgenskaper(page);
    await page.locator('.cf-status').click();
    await apneEgenskaper(page);
    await page.locator('.cf-liste').getByRole('button', { name: 'Haleledd' }).click();
    await expect(page.getByText('Leddet er målt fritt til ±65° i Blender.')).toBeVisible();
    const vinkel = page.getByRole('textbox', { name: 'Vinkel i leddet' });
    await vinkel.fill('90');
    await vinkel.press('Enter');
    // clamped to the measured limit
    await expect(vinkel).toHaveValue('65');
    await ferdig(page);
    await lukkEgenskaper(page);
    await page.getByRole('button', { name: 'Vrikk' }).click();
    await expect(page.getByRole('button', { name: 'Stopp vrikkingen' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: 'Stopp vrikkingen' }).click();
  });

  test('Tilbehør er planlagt, og eksporten er én STL per modul med kontrollrapport', async ({ page }) => {
    await page.getByRole('tab', { name: /Tilbehør/ }).click();
    await expect(page.getByText('Tilbehør kommer i en senere fase.')).toBeVisible();
    await page.getByRole('tab', { name: 'Hoder' }).click();
    await liteDyr(page);
    await page.getByRole('button', { name: /Eksporter/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Se over før eksport' });
    await expect(dialog.getByText(/Filene er i printposisjon/)).toBeVisible({ timeout: 20_000 });
    await dialog.locator('summary', { hasText: 'Last ned' }).click();
    await expect(dialog.getByRole('menuitem', { name: 'Last ned STL: Dragehode' })).toBeVisible();
    await expect(dialog.getByRole('menuitem', { name: 'Last ned STL: Bein 2' })).toBeVisible();
    const nedlasting = page.waitForEvent('download');
    await dialog.getByRole('menuitem', { name: /kontrollrapport/i }).click();
    expect((await nedlasting).suggestedFilename()).toMatch(/kontrollrapport\.json$/);
  });

  test('har ingen tilgjengelighetsfeil', async ({ page, isMobile }) => {
    await liteDyr(page);
    await page.getByRole('tab', { name: 'Hale' }).click();
    await kort(page, 'Halespiss').click();
    await apneEgenskaper(page);
    const r = await new AxeBuilder({ page })
      .include('.cf-overlegg')
      .include(isMobile ? '.ark' : '.inspektor')
      .analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
});
