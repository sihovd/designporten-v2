// Starter Chromium. Bruker Playwrights egen nettleser hvis den finnes, ellers den som er installert i miljøet.
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';

export async function startNettleser() {
  const sti = process.env.CHROMIUM_STI || '/opt/pw-browsers/chromium';
  try {
    return await chromium.launch();
  } catch (e) {
    if (existsSync(sti)) return chromium.launch({ executablePath: sti });
    throw e;
  }
}
