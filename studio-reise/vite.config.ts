import { defineConfig, Plugin } from 'vite';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROSJEKTER, prosjektRader, prosjektSide } from './src/innhold/sider';

const rot = __dirname;

/**
 * Innholdet lever utenfor motoren: prosjektene i src/innhold/prosjekter.json blir både
 * rader på forsiden og egne sider (prosjekter/<slug>/index.html), skrevet før bygging.
 */
function lagProsjektsider(): Record<string, string> {
  rmSync(resolve(rot, 'prosjekter'), { recursive: true, force: true });
  const inn: Record<string, string> = { main: resolve(rot, 'index.html') };
  for (const p of PROSJEKTER) {
    const dir = resolve(rot, 'prosjekter', p.slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, 'index.html'), prosjektSide(p));
    inn[p.slug] = resolve(dir, 'index.html');
  }
  return inn;
}

function innhold(): Plugin {
  return {
    name: 'studio-innhold',
    transformIndexHtml(html) {
      return html.replace('<!--PROSJEKTER-->', prosjektRader());
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [innhold()],
  build: { target: 'es2020', rollupOptions: { input: lagProsjektsider() } },
  server: { host: true, port: 5173 },
});
