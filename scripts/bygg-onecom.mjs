/**
 * Builds the site for web hosting with PHP and no Node (one.com):
 * a fully static build (DP_MAAL=php) plus the PHP form routes and Apache
 * settings from php/, and Sign Forge from its own build
 * (scripts/bygg-signforge.mjs) in place of the website's page for it.
 * The result in dist/ can be uploaded as it is, or split into the parts'
 * own packages with scripts/pakk-deler.mjs. See docs/utgivelse.md.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { byggoppsett } from './onecom-oppsett.mjs';
import { lagNokler } from './cms-nokler.mjs';
import { APPSTI, byggSignforge } from './bygg-signforge.mjs';

if (process.argv.includes('--test')) process.env.DP_TEST = 'true';
const { base, test } = byggoppsett();

rmSync('dist', { recursive: true, force: true });

const bygg = spawnSync('npx', ['astro', 'build'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, DP_MAAL: 'php' },
});
if (bygg.status !== 0) process.exit(bygg.status ?? 1);

// Sign Forge comes from its own build, never from the website's /_astro/ (stage D)
const signforge = await byggSignforge({ test, ut: 'var/bygg/signforge' });
rmSync(`dist/${APPSTI}`, { recursive: true, force: true });
cpSync(`var/bygg/signforge/${APPSTI}`, `dist/${APPSTI}`, { recursive: true });

cpSync('php', 'dist', { recursive: true });
// The product template (src/lib/handel/mal.ts) is for the server only: it
// fills it in for every product Studio has (php/api/_katalog.php).
mkdirSync('dist/api/cms/maler', { recursive: true });
renameSync('dist/produkter/mal/index.html', 'dist/api/cms/maler/produkt.html');
rmSync('dist/produkter/mal', { recursive: true, force: true });
rmSync('dist/api/oppsett.eksempel.php');
rmSync('dist/api/cms/konfig.eksempel.php');
rmSync('dist/api/konto/konfig.eksempel.php');
rmSync('dist/api/stripe/konfig.eksempel.php');
writeFileSync('dist/api/cms/nokler.json', `${JSON.stringify(lagNokler('dist'), null, 2)}\n`);
writeFileSync(
  'dist/api/bygg.php',
  `<?php\nreturn ['base' => '${base}', 'test' => ${test ? 'true' : 'false'}];\n`,
);
let apache = readFileSync('dist/.htaccess', 'utf8')
  .replace('ErrorDocument 404 /404.html', `ErrorDocument 404 ${base}404.html`)
  .replace('m#^/_astro/#', `m#^${base}_astro/#`)
  .replaceAll('%{DOCUMENT_ROOT}/api/cms/', `%{DOCUMENT_ROOT}${base}api/cms/`);
apache = apache.replace(/(RewriteRule \^\S+\.html\$ )\/(\S+)( \[R=301,L\])/g, `$1${base}$2$3`);
if (test)
  apache +=
    '\n<IfModule mod_headers.c>\n  Header always set X-Robots-Tag "noindex, nofollow, noarchive"\n</IfModule>\n';
writeFileSync('dist/.htaccess', apache);
const manifest = JSON.parse(readFileSync('dist/site.webmanifest', 'utf8'));
manifest.start_url = base;
manifest.scope = base;
manifest.icons = manifest.icons.map((ikon) => ({ ...ikon, src: `${base}${ikon.src.slice(1)}` }));
writeFileSync('dist/site.webmanifest', JSON.stringify(manifest, null, 2));
// A subdirectory robots.txt is informational only: crawlers use the origin root.
// HTML meta + X-Robots-Tag enforce test noindex without changing live robots.txt.
if (test) writeFileSync('dist/robots.txt', `User-agent: *\nDisallow: ${base}\n`);
const commit = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
const status = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' });
writeFileSync(
  'dist/deployment.json',
  JSON.stringify({
    prosjekt: 'designporten-v2',
    base,
    test,
    commit: commit.status === 0 ? commit.stdout.trim() : null,
    endret: status.status !== 0 || Boolean(status.stdout.trim()),
    signforge: signforge.versjon,
  }),
);

for (const fil of [
  'index.html',
  '404.html',
  'api/katalog.json',
  'skjema/kvittering/index.html',
  'api/foresporsel/index.php',
  'api/bestilling/index.php',
  'api/kasse/index.php',
  'api/kasse/okt/index.php',
  'api/stripe/_stripe.php',
  'api/stripe/webhook/index.php',
  'api/stripe/.htaccess',
  'api/stripe/data/.htaccess',
  'api/bygg.php',
  '.htaccess',
  'api/.htaccess',
  'api/.user.ini',
  'api/_henvendelse.php',
  'api/cms/index.php',
  'api/cms/side.php',
  'api/cms/nokler.json',
  'api/cms/.htaccess',
  'api/cms/data/.htaccess',
  'api/cms/_medier.php',
  'api/cms/_crm.php',
  'api/cms/maler/produkt.html',
  'api/_katalog.php',
  'api/cms/_studio.php',
  'api/cms/blogg.php',
  'api/konto/index.php',
  'api/konto/_konto.php',
  'api/konto/_db.php',
  'api/konto/_admin.php',
  'api/konto/_grensesnitt.php',
  'api/konto/_epost.php',
  'api/konto/_prosjekter.php',
  'api/konto/_abonnement.php',
  'api/konto/tjenester.json',
  'api/konto/.htaccess',
  'blogg/index.html',
  'medier/.htaccess',
  'skjema/ikke-sendt/index.html',
  `${APPSTI}index.html`,
  `${APPSTI}_app/${signforge.versjon}/fonter/archivo-800.woff`,
]) {
  if (!existsSync(`dist/${fil}`)) {
    console.error(`bygg-onecom: dist/${fil} mangler.`);
    process.exit(1);
  }
}
if (existsSync('dist/server') || existsSync('dist/client')) throw new Error('Unexpected Node build output.');
console.warn('bygg-onecom: dist/ er klar til opplasting.');
