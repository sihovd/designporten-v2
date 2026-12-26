/**
 * The CRM in the CMS (php/api/cms/_crm.php, docs/crm.md) and the forms that
 * feed it (php/api/_henvendelse.php), against PHP's built-in server and SQLite.
 * Skipped when PHP with pdo_sqlite is not installed. Against MySQL/MariaDB
 * instead, like scripts/cms.test.mjs:
 *   DP_CMS_MYSQL="host=127.0.0.1;port=3307" DP_CMS_BRUKER=… DP_CMS_PASSORD=… node --test scripts/crm.test.mjs
 */
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  harPhp,
  klient,
  mysql,
  nyttMedlem,
  ryddMysql,
  settUrl,
  sql,
  startServer,
  url,
} from './konto-testhjelp.mjs';

const PORT = 5300 + Math.floor(Math.random() * 400);
const PASSORD = 'et-langt-passord';

const KONTAKT = {
  skjema: 'kontakt',
  beskrivelse: 'Kan dere printe en holder til sykkelen?',
  navn: 'Kari Nordmann',
  epost: 'kari@example.no',
};
const IDE_BEDRIFT = {
  skjema: 'ide',
  start: 'tegning',
  kundetype: 'bedrift',
  firma: 'Fjord & Co AS',
  orgnr: '912 345 678',
  beskrivelse: 'Vi trenger 50 braketter.',
  mal: '40 × 20 mm',
  antall: '11–100',
  navn: 'Per Hansen',
  epost: 'per@fjord.example',
  telefon: '900 00 000',
  fillenke: 'https://filer.example/tegning',
};

describe('CRM', { skip: !harPhp && 'PHP med pdo_sqlite er ikke installert' }, () => {
  let rot;
  let server;
  let nesteIp = 1;
  const admin = klient();
  const redaktor = klient();

  /** Sends a form as a browser with JavaScript does. Every call comes from its own address unless `ip` is given. */
  async function send(felter, { filer = [], epost = 'ok', ip = `10.0.0.${nesteIp++}`, hoder = {} } = {}) {
    const skjema = new FormData();
    for (const [k, v] of Object.entries(felter)) skjema.append(k, v);
    for (const [navn, innhold] of filer) skjema.append('filer[]', new Blob([innhold]), navn);
    const svar = await fetch(`${url()}/api/foresporsel/`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'X-DP-Test-Epost': epost, 'X-DP-Test-Ip': ip, ...hoder },
      body: skjema,
      redirect: 'manual',
    });
    const tekst = await svar.text();
    return {
      status: svar.status,
      sted: svar.headers.get('location'),
      data: tekst ? JSON.parse(tekst) : null,
    };
  }
  async function bestill(kropp, { epost = 'ok', ip = `10.0.1.${nesteIp++}`, hoder = {} } = {}) {
    const svar = await fetch(`${url()}/api/bestilling/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-DP-Test-Epost': epost, 'X-DP-Test-Ip': ip, ...hoder },
      body: JSON.stringify(kropp),
    });
    return { status: svar.status, data: await svar.json() };
  }
  const post = (r, kropp, hoder = {}) =>
    admin.cms(r, { kropp, hoder: { 'X-DP-Test-Epost': 'ok', ...hoder } });
  const hent = async (r, sok = '') => (await admin.cms(r, { sok })).data;
  const henvendelse = (referanse) => hent('henvendelse', `&referanse=${referanse}`);
  const epost = (referanse) => JSON.parse(readFileSync(join(rot.sti, 'epost', `${referanse}.json`), 'utf8'));
  const antallEposter = () =>
    existsSync(join(rot.sti, 'epost')) ? readdirSync(join(rot.sti, 'epost')).length : 0;
  const antall = (tabell) => Number(sql(rot, `SELECT COUNT(*) AS n FROM ${tabell}`)[0].n);
  const mappe = (id) => join(rot.sti, 'api/cms/data/henvendelser', String(id));
  /** Moves a customer and the enquiries back in time. */
  const gjorGammel = (kundeId, tid) => {
    sql(rot, 'UPDATE cms_kontakter SET endret = ? WHERE id = ?', [tid, kundeId]);
    sql(rot, 'UPDATE cms_henvendelser SET endret = ? WHERE kontakt_id = ?', [tid, kundeId]);
  };

  const VASE = {
    id: 'vase',
    navn: 'Vase',
    status: 'bekreftet',
    prisOre: 24900,
    farger: [{ id: 'hvit', navn: 'Hvit' }],
    materialer: ['PLA'],
    egenTekst: null,
    kortBeskrivelse: 'En vase.',
    beskrivelse: 'En vase.',
    kategori: 'interior',
    kategoriNavn: 'Interiør',
    bilde: '/vase.webp',
    bildeData: { src: '/vase.webp', alt: 'Vase', bredde: 900, hoyde: 900, konsept: true, midlertidig: true },
    bildeAlternativ: null,
    mal: null,
    generator: null,
    rekkefolge: 1,
    lagtTil: '2026-09-28',
    href: '/produkter/vase/',
  };

  before(async () => {
    settUrl(`http://127.0.0.1:${PORT}`);
    ({ rot, server } = await startServer({ port: PORT, arbeidere: 4 }));
    writeFileSync(
      join(rot.sti, 'api/katalog.json'),
      JSON.stringify({ dokumentVersjon: 1, butikk: { betaling: false, frakt: [] }, produkter: [VASE] }),
    );
    const eier = { epost: 'eier@example.no', navn: 'Eier', passord: PASSORD };
    assert.equal(
      (await admin.cms('oppsett', { kropp: { ...eier, kode: 'test-oppsettkode-1234' } })).status,
      200,
    );
    const red = { epost: 'red@example.no', navn: 'Redaktør', passord: PASSORD, rolle: 'redaktor' };
    assert.equal((await admin.cms('bruker', { kropp: red })).status, 200);
    assert.equal((await redaktor.cms('logginn', { kropp: red })).status, 200);
  });

  after(() => {
    server?.kill();
    if (rot) for (const d of [rot.sti, rot.post]) rmSync(d, { recursive: true, force: true });
    ryddMysql();
  });

  beforeEach(() => {
    for (const t of ['cms_henvendelse_logg', 'cms_henvendelser', 'cms_kontakter', 'cms_ordrer', 'cms_forsok'])
      sql(rot, `DELETE FROM ${t}`);
    for (const m of [join(rot.sti, 'epost'), join(rot.sti, 'api/cms/data/henvendelser')])
      rmSync(m, { recursive: true, force: true });
  });

  // ---------------------------------------------------------------- Mottaket

  test('kontaktskjemaet: henvendelsen lagres, og varselet har samme referanse og lenke til CMS-et', async () => {
    const svar = await send(KONTAKT);
    assert.equal(svar.status, 200);
    assert.match(svar.data.referanse, /^DP-\d{8}-[A-Z0-9]{5}$/);
    assert.equal(svar.data.kanal, 'epost');
    const { henvendelse: h, kunde, logg } = await henvendelse(svar.data.referanse);
    assert.equal(h.omrade, 'print');
    assert.equal(h.kilde, 'kontakt');
    assert.equal(h.status, 'ny');
    assert.equal(h.varslet, true);
    assert.equal(h.emne, 'Melding fra Kari Nordmann');
    assert.deepEqual(h.felter, [
      ['Melding', KONTAKT.beskrivelse],
      ['Navn', KONTAKT.navn],
      ['E-post', KONTAKT.epost],
      ['Telefon', ''],
      ['Vedlegg', ''],
    ]);
    assert.equal(kunde.navn, 'Kari Nordmann');
    assert.equal(kunde.epost, 'kari@example.no');
    // the contact form does not ask who the visitor is, so nothing is guessed
    assert.equal(kunde.kundetype, null);
    assert.deepEqual(
      logg.map((l) => [l.type, l.tekst]),
      [['epost', 'Varsel sendt på e-post']],
    );
    const { tekst } = epost(svar.data.referanse);
    assert.match(tekst, new RegExp(`Referanse: ${svar.data.referanse}`));
    assert.match(tekst, /Kan dere printe en holder til sykkelen\?/);
    assert.ok(tekst.includes(`https://designporten.no/cms/#/henvendelser/${svar.data.referanse}`));
  });

  test('uten JavaScript: skjemaet lagres likt og sender videre til kvitteringen', async () => {
    const svar = await send(KONTAKT, { hoder: { Accept: 'text/html' } });
    assert.equal(svar.status, 303);
    assert.match(svar.sted, /^\/skjema\/kvittering\/kontakt\//);
    assert.equal(antall('cms_henvendelser'), 1);
  });

  test('idéskjemaet fra en bedrift: firma, organisasjonsnummer og alle feltene følger med', async () => {
    const svar = await send(IDE_BEDRIFT, { filer: [['tegning.pdf', 'PDF-innhold']] });
    assert.equal(svar.status, 200);
    const { henvendelse: h, kunde } = await henvendelse(svar.data.referanse);
    assert.equal(h.kilde, 'ide');
    assert.equal(kunde.kundetype, 'bedrift');
    assert.equal(kunde.firma, 'Fjord & Co AS');
    assert.equal(kunde.orgnr, '912345678');
    assert.equal(kunde.telefon, '900 00 000');
    assert.equal(h.felter.find(([n]) => n === 'Antall')[1], '11–100');
    assert.equal(h.felter.find(([n]) => n === 'Lenke til filer')[1], 'https://filer.example/tegning');
    // the file goes by e-mail, and a copy stays in the closed folder on the server
    assert.deepEqual(h.vedlegg, [
      { navn: 'tegning.pdf', type: 'application/octet-stream', storrelse: 11, finnes: true },
    ]);
    assert.deepEqual(readdirSync(mappe(h.id)), ['0.bin']);
    assert.equal(
      Buffer.from(epost(svar.data.referanse).vedlegg[0].innhold, 'base64').toString(),
      'PDF-innhold',
    );
  });

  test('Studio-skjemaet: området og valgene fra kalkulatoren følger med, ukjente valg gjør ikke det', async () => {
    const svar = await send({ ...KONTAKT, omrade: 'studio', kategori: 'minispill,<b>x</b>,webapplikasjon' });
    const { henvendelse: h } = await henvendelse(svar.data.referanse);
    assert.equal(h.omrade, 'studio');
    assert.equal(h.kilde, 'studio-kontakt');
    assert.deepEqual(h.kategorier, ['webapplikasjon', 'minispill']);
    assert.match(epost(svar.data.referanse).tekst, /Område:\nDesignporten Studio/);
  });

  test('handlekurven: en bestillingsforespørsel blir en henvendelse med varene og designfilen', async () => {
    const svar = await bestill({
      navn: 'Ola',
      epost: 'ola@example.no',
      melding: 'Gjerne før jul.',
      linjer: [
        { produktId: 'vase', antall: 2, valg: { farge: 'hvit', materiale: 'PLA' } },
        {
          produktId: 'skaperverksted-signgen',
          antall: 1,
          valg: {},
          design: {
            id: 'design_abc',
            generator: 'signgen',
            navn: 'Hytta',
            sammendrag: ['Bredde 200 mm'],
            dokument: { versjon: 1, generator: 'signgen', lag: [] },
          },
        },
      ],
    });
    assert.equal(svar.status, 200, JSON.stringify(svar.data));
    const { henvendelse: h } = await henvendelse(svar.data.referanse);
    assert.equal(h.kilde, 'bestilling');
    assert.match(h.utdrag, /^Gjerne før jul\. 2 × Vase/);
    assert.equal(h.vedlegg[0].navn, 'design-design_abc.json');
    assert.match(h.felter.find(([n]) => n === 'Varer')[1], /Hytta/);
    assert.equal((await hent('henvendelser', '&sok=vase')).treff, 1);
  });

  test('en kjent adresse blir samme kunde: tomme felt fylles, det som står der, overskrives ikke', async () => {
    await send({ ...KONTAKT, telefon: '' });
    const andre = await send({ ...IDE_BEDRIFT, navn: 'K. Nordmann', epost: '  KARI@Example.no ' });
    assert.equal(antall('cms_kontakter'), 1);
    const { kunde, henvendelse: h, andre: andreHenvendelser } = await henvendelse(andre.data.referanse);
    assert.equal(kunde.navn, 'Kari Nordmann');
    assert.equal(kunde.telefon, '900 00 000');
    assert.equal(kunde.firma, 'Fjord & Co AS');
    assert.equal(kunde.kundetype, 'bedrift');
    // what was typed this time stays on the enquiry
    assert.equal(h.avsender.navn, 'K. Nordmann');
    assert.equal(andreHenvendelser.length, 1);
    await send({ ...KONTAKT, telefon: '911 11 111' });
    assert.equal((await henvendelse(andre.data.referanse)).kunde.telefon, '900 00 000');
  });

  test('to adresser som bare skiller seg på å og a, er to kunder', async () => {
    await send({ ...KONTAKT, epost: 'kåre@example.no' });
    await send({ ...KONTAKT, epost: 'kare@example.no' });
    assert.equal(antall('cms_kontakter'), 2);
  });

  test('samme innsending to ganger blir én henvendelse og ett varsel, også samtidig', async () => {
    const felter = { ...KONTAKT, idem: '0f8fad5b-d9cb-469f-a165-70867728950e' };
    const ip = '10.9.0.1';
    const svar = await Promise.all([1, 2, 3, 4].map(() => send(felter, { ip })));
    svar.push(await send(felter, { ip }));
    assert.deepEqual([...new Set(svar.map((s) => s.status))], [200]);
    assert.equal(new Set(svar.map((s) => s.data.referanse)).size, 1);
    assert.equal(antall('cms_henvendelser'), 1);
    assert.equal(antallEposter(), 1);
    // the visitor changed the message and sent again: that is a new enquiry
    const ny = await send({ ...felter, beskrivelse: 'Og en til veggen.' }, { ip });
    assert.notEqual(ny.data.referanse, svar[0].data.referanse);
    assert.equal(antall('cms_henvendelser'), 2);
  });

  test('uten nøkkel, eller med en ugyldig nøkkel, blir hver innsending en henvendelse', async () => {
    await send(KONTAKT);
    await send(KONTAKT);
    await send({ ...KONTAKT, idem: 'kort' });
    assert.equal(antall('cms_henvendelser'), 3);
  });

  test('robotfellen lagrer ingenting og sender ingenting', async () => {
    const svar = await send({ ...KONTAKT, nettside: 'https://spam.example' });
    assert.equal(svar.status, 200);
    assert.equal(antall('cms_henvendelser') + antall('cms_kontakter') + antallEposter(), 0);
  });

  test('grensene: åtte per adresse på ti minutter og åtte per e-post i timen, så 429 med forklaring', async () => {
    for (let i = 0; i < 8; i++)
      assert.equal((await send({ ...KONTAKT, epost: `k${i}@example.no` }, { ip: '10.8.0.1' })).status, 200);
    const nei = await send({ ...KONTAKT, epost: 'k9@example.no' }, { ip: '10.8.0.1' });
    assert.equal(nei.status, 429);
    assert.match(nei.data.grunn, /Vent ti minutter/);
    // someone else is not affected
    assert.equal((await send(KONTAKT, { ip: '10.8.0.2' })).status, 200);
    for (let i = 0; i < 7; i++) assert.equal((await send(KONTAKT)).status, 200);
    const nei2 = await send(KONTAKT);
    assert.equal(nei2.status, 429);
    assert.match(nei2.data.grunn, /Vent en time/);
    assert.equal(antall('cms_henvendelser'), 16);
    const bestilling = await bestill({
      navn: 'Kari',
      epost: KONTAKT.epost,
      linjer: [{ produktId: 'vase', antall: 1, valg: { farge: 'hvit', materiale: 'PLA' } }],
    });
    assert.equal(bestilling.status, 429);
  });

  // ---------------------------------------------------------------- Når noe ikke virker

  test('databasen svarer ikke: skjemaet går på e-post som før, og feiler e-posten også, får kunden vite det', async () => {
    const hoder = { 'X-DP-Test-Cms': 'feil' };
    const svar = await send(KONTAKT, { hoder });
    assert.equal(svar.status, 200);
    assert.match(epost(svar.data.referanse).tekst, /holder til sykkelen/);
    assert.equal(antall('cms_henvendelser'), 0);
    const feil = await send(KONTAKT, { hoder, epost: 'feil' });
    assert.equal(feil.status, 503);
    assert.match(feil.data.grunn, /kunne ikke sendes/);
  });

  test('uten CMS virker skjemaene som før: bare e-post', async () => {
    const hoder = { 'X-DP-Test-Cms': 'av' };
    assert.equal((await send(KONTAKT, { hoder })).status, 200);
    const ikkeSatt = await send(KONTAKT, { hoder, epost: '' });
    assert.equal(ikkeSatt.status, 503);
    assert.match(ikkeSatt.data.grunn, /ikke koblet til e-post/);
    assert.equal(antall('cms_henvendelser'), 0);
  });

  test('e-posten feiler: kunden får kvittering, filene tas vare på, og varselet kan sendes igjen', async () => {
    const svar = await send(IDE_BEDRIFT, {
      epost: 'feil',
      filer: [
        ['skisse.png', 'bilde'],
        ['../../ond.svg', '<svg/>'],
      ],
    });
    assert.equal(svar.status, 200);
    assert.match(svar.data.referanse, /^DP-/);
    const { henvendelse: h, logg } = await henvendelse(svar.data.referanse);
    assert.equal(h.varslet, false);
    assert.equal(logg[0].tekst, 'Varselet kunne ikke sendes');
    assert.deepEqual(
      h.vedlegg.map((v) => [v.navn, v.finnes]),
      [
        ['skisse.png', true],
        ['ond.svg', true],
      ],
    );
    assert.deepEqual(readdirSync(mappe(h.id)).sort(), ['0.bin', '1.bin']);
    assert.equal((await hent('crm-tall')).tall.ikkeVarslet, 1);

    const fil = await admin.cms('henvendelse-fil', { sok: `&id=${h.id}&nr=1` });
    assert.equal(fil.status, 200);
    assert.equal(fil.type, 'application/octet-stream');
    assert.match(fil.hoder.get('content-disposition'), /^attachment;.*ond\.svg/);
    assert.equal(Buffer.from(fil.data).toString(), '<svg/>');
    assert.equal((await redaktor.cms('henvendelse-fil', { sok: `&id=${h.id}&nr=1` })).status, 403);

    const feilet = await post('henvendelse-varsle-igjen', { id: h.id }, { 'X-DP-Test-Epost': 'feil' });
    assert.equal(feilet.status, 502);
    assert.equal(existsSync(mappe(h.id)), true);
    const sendt = await post('henvendelse-varsle-igjen', { id: h.id });
    assert.equal(sendt.status, 200);
    assert.equal(sendt.data.henvendelse.varslet, true);
    assert.equal(epost(svar.data.referanse).vedlegg.length, 2);
    // an e-mail can be lost on its way, so the files stay for a while
    assert.equal((await admin.cms('henvendelse-fil', { sok: `&id=${h.id}&nr=1` })).status, 200);
  });

  test('vedleggene ligger på serveren i 30 dager, og de eldste viker når det ikke er plass', async () => {
    const filer = [['skisse.png', 'bilde']];
    const ny = async (valg) => henvendelse((await send(IDE_BEDRIFT, { filer, ...valg })).data.referanse);
    const [gammel, uvarslet, fersk] = [await ny(), await ny({ epost: 'feil' }), await ny()].map(
      (d) => d.henvendelse,
    );
    assert.equal(Date.parse(fersk.filerTil) - Date.parse(fersk.opprettet), 30 * 86400e3);
    sql(rot, "UPDATE cms_henvendelser SET opprettet = '2026-01-01T00:00:00Z' WHERE id IN (?, ?)", [
      gammel.id,
      uvarslet.id,
    ]);
    const ligger = () => [gammel, uvarslet, fersk].map((h) => existsSync(mappe(h.id)));

    await hent('henvendelser');
    assert.deepEqual(ligger(), [false, true, true], 'filer uten varsel venter på det');
    assert.equal((await admin.cms('henvendelse-fil', { sok: `&id=${gammel.id}&nr=0` })).status, 404);
    // once more: the files were in the first e-mail, and the new one says so
    assert.equal((await post('henvendelse-varsle-igjen', { id: gammel.id })).status, 200);
    assert.match(epost(gammel.referanse).tekst, /fulgte med det første varselet/);

    await post('henvendelse-status', { id: uvarslet.id, status: 'spam', endret: uvarslet.endret });
    await hent('henvendelser');
    assert.deepEqual(ligger(), [false, false, true]);

    // full: the oldest makes room for the new one
    truncateSync(join(mappe(fersk.id), '0.bin'), 300 * 1024 * 1024);
    const neste = (await ny()).henvendelse;
    assert.equal(existsSync(mappe(fersk.id)), false);
    assert.equal(neste.vedlegg[0].finnes, true);
    // full of files that still wait for their e-mail: the new ones only go by e-mail
    truncateSync(join(mappe(neste.id), '0.bin'), 300 * 1024 * 1024);
    sql(rot, 'UPDATE cms_henvendelser SET varslet = 0 WHERE id = ?', [neste.id]);
    const siste = (await ny()).henvendelse;
    assert.equal(siste.vedlegg[0].finnes, false);
    assert.equal(siste.varslet, true);
    assert.equal(epost(siste.referanse).vedlegg.length, 1);
    const verst = await ny({ epost: 'feil' });
    assert.match(verst.logg[0].tekst, /Be kunden sende dem på nytt/);
  });

  test('e-post er ikke satt opp: henvendelsen lagres likevel, og CMS-et sier hvorfor den ikke er varslet', async () => {
    const svar = await send(KONTAKT, { epost: '' });
    assert.equal(svar.status, 200);
    const { henvendelse: h, logg } = await henvendelse(svar.data.referanse);
    assert.equal(h.varslet, false);
    assert.match(logg[0].tekst, /e-post er ikke satt opp/);
  });

  // ---------------------------------------------------------------- Tilgang

  test('bare administratoren ser og endrer kunder: 401 uten innlogging, 403 for redaktør og agent', async () => {
    const svar = await send(KONTAKT);
    const { henvendelse: h, kunde } = await henvendelse(svar.data.referanse);
    const agent = await admin.cms('bruker', {
      kropp: { navn: 'Agent', rolle: 'agent', rettigheter: ['forslag', 'utkast', 'publiser'] },
    });
    const nokkel = { Authorization: `Bearer ${agent.data.nokkel}` };
    const les = [
      'crm-tall',
      'henvendelser',
      'henvendelse',
      'henvendelse-fil',
      'kunder',
      'kunde',
      'crm-eksport',
    ];
    const skriv = [
      ['henvendelse-status', { id: h.id, status: 'spam', endret: h.endret }],
      ['henvendelse-tildel', { id: h.id, bruker: null, endret: h.endret }],
      ['henvendelse-notat', { id: h.id, tekst: 'x' }],
      ['henvendelse-notat-slett', { id: 1 }],
      ['henvendelse-varsle-igjen', { id: h.id }],
      ['kunde-lagre', { id: kunde.id, navn: 'x', endret: kunde.endret }],
      ['kunde-anonymiser', { id: kunde.id, bekreft: true }],
      ['crm-rydd', { bekreft: true }],
    ];
    for (const [hvem, k, status, hoder] of [
      ['ingen', klient(), 401, {}],
      ['redaktør', redaktor, 403, {}],
      ['agent', klient(), 403, nokkel],
    ]) {
      for (const r of les)
        assert.equal((await k.cms(r, { sok: `&id=${h.id}&nr=0`, hoder })).status, status, `${hvem} ${r}`);
      for (const [r, kropp] of skriv)
        assert.equal((await k.cms(r, { kropp, hoder })).status, status, `${hvem} ${r}`);
    }
    assert.equal((await admin.cms('crm-rydd')).status, 405);
    assert.equal((await redaktor.cms('oversikt')).data.oversikt.kunder, null);
    assert.equal((await redaktor.cms('oversikt')).data.oversikt.salg, null);
    const etter = await henvendelse(svar.data.referanse);
    assert.equal(etter.henvendelse.status, 'ny');
    assert.equal(etter.kunde.navn, 'Kari Nordmann');
  });

  test('aktivitetsloggen, som redaktøren kan lese, har ingen opplysninger om kunder', async () => {
    const svar = await send({ ...IDE_BEDRIFT, telefon: '987 65 432' });
    const { henvendelse: h, kunde } = await henvendelse(svar.data.referanse);
    await post('henvendelse-notat', { id: h.id, tekst: 'Ringte Per om hemmelig pris' });
    const naa = (await henvendelse(svar.data.referanse)).henvendelse;
    await post('henvendelse-status', { id: h.id, status: 'i_dialog', endret: naa.endret });
    await post('kunde-lagre', {
      id: kunde.id,
      endret: kunde.endret,
      firma: 'Hemmelig firma',
      notat: 'x-notat',
    });
    await post('kunde-anonymiser', { id: kunde.id, bekreft: true });
    const logg = JSON.stringify((await redaktor.cms('logg')).data);
    assert.match(logg, /henvendelse\.status/);
    assert.match(logg, /kunde\.endre/);
    for (const ord of ['Per', 'fjord', 'Hemmelig', 'hemmelig', '987', 'x-notat', 'braketter'])
      assert.ok(!logg.includes(ord), `aktivitetsloggen inneholder «${ord}»`);
  });

  // ---------------------------------------------------------------- Arbeidet med henvendelser

  test('status, ansvar og notater lagres med hvem og når, og en gammel visning kan ikke skrive over', async () => {
    const { referanse } = (await send(KONTAKT)).data;
    const { henvendelse: h, valg } = await henvendelse(referanse);
    assert.deepEqual(Object.keys(valg.statuser), [
      'ny',
      'i_dialog',
      'tilbud_sendt',
      'avtale',
      'avsluttet',
      'tapt',
      'spam',
    ]);
    // stored a minute ago, so the next change gets another time
    sql(rot, "UPDATE cms_henvendelser SET endret = '2026-01-01T00:00:00Z' WHERE id = ?", [h.id]);
    const endret = '2026-01-01T00:00:00Z';
    const ny = await post('henvendelse-status', { id: h.id, status: 'tilbud_sendt', endret });
    assert.equal(ny.status, 200);
    assert.equal(ny.data.henvendelse.status, 'tilbud_sendt');
    assert.deepEqual(
      [ny.data.logg[0].type, ny.data.logg[0].tekst, ny.data.logg[0].av],
      ['status', 'ny>tilbud_sendt', 'Eier'],
    );
    const gammel = await post('henvendelse-status', { id: h.id, status: 'tapt', endret });
    assert.equal(gammel.status, 409);
    assert.match(gammel.data.feil, /endret i mellomtiden/);
    assert.equal((await post('henvendelse-status', { id: h.id, status: 'solgt', endret })).status, 422);
    assert.equal((await post('henvendelse-status', { id: 999999, status: 'tapt', endret })).status, 404);

    const meg = valg.ansvarlige[0];
    assert.deepEqual(
      valg.ansvarlige.map((a) => a.navn),
      ['Eier'],
    );
    const tildelt = await post('henvendelse-tildel', {
      id: h.id,
      bruker: meg.id,
      endret: ny.data.henvendelse.endret,
    });
    assert.equal(tildelt.data.henvendelse.tildelt, meg.id);
    const redaktorId = (await hent('brukere')).brukere.find((b) => b.rolle === 'redaktor').id;
    assert.equal(
      (
        await post('henvendelse-tildel', {
          id: h.id,
          bruker: redaktorId,
          endret: tildelt.data.henvendelse.endret,
        })
      ).status,
      422,
    );

    const notat = await post('henvendelse-notat', { id: h.id, tekst: '  Ringte.\r\nVil ha blå.  ' });
    assert.equal(notat.data.logg[0].tekst, 'Ringte.\nVil ha blå.');
    assert.equal((await post('henvendelse-notat', { id: h.id, tekst: '   ' })).status, 422);
    assert.equal((await post('henvendelse-notat', { id: h.id, tekst: 'x'.repeat(4001) })).status, 422);
    const slettet = await post('henvendelse-notat-slett', { id: notat.data.logg[0].id });
    assert.ok(!slettet.data.logg.some((l) => l.type === 'notat'));
    // only notes can be deleted, never the history
    assert.equal((await post('henvendelse-notat-slett', { id: slettet.data.logg.at(-1).id })).status, 404);
  });

  test('listen: åpne først, filter på status og område, søk, sider, og spam bare når man ber om det', async () => {
    const refs = [];
    for (let i = 0; i < 27; i++) {
      sql(rot, 'DELETE FROM cms_forsok');
      const studio = i % 2 ? { omrade: 'studio' } : {};
      const svar = await send({
        ...KONTAKT,
        ...studio,
        navn: `Kunde ${i}`,
        epost: `kunde${i}@example.no`,
        beskrivelse: i === 3 ? '100 % ull_test' : `Melding nummer ${i}`,
      });
      refs.push(svar.data.referanse);
    }
    const id = async (i) => (await henvendelse(refs[i])).henvendelse;
    for (const [i, status] of [
      [0, 'spam'],
      [1, 'avsluttet'],
    ]) {
      const h = await id(i);
      assert.equal((await post('henvendelse-status', { id: h.id, status, endret: h.endret })).status, 200);
    }
    const forste = await hent('henvendelser');
    assert.equal(forste.treff, 25);
    assert.equal(forste.sider, 1);
    assert.equal(forste.henvendelser[0].navn, 'Kunde 26');
    assert.deepEqual(forste.antall, {
      ny: 25,
      i_dialog: 0,
      tilbud_sendt: 0,
      avtale: 0,
      avsluttet: 1,
      tapt: 0,
      spam: 1,
    });
    const alle = await hent('henvendelser', '&status=alle&side=2');
    assert.equal(alle.treff, 26);
    assert.equal(alle.side, 2);
    assert.deepEqual(
      alle.henvendelser.map((h) => h.navn),
      ['Kunde 1'],
    );
    assert.equal((await hent('henvendelser', '&status=alle&side=99')).side, 2);
    assert.equal((await hent('henvendelser', '&status=spam')).treff, 1);
    assert.equal((await hent('henvendelser', '&status=alle&omrade=studio')).treff, 13);
    const sok = async (q) => (await hent('henvendelser', `&status=alle&sok=${encodeURIComponent(q)}`)).treff;
    assert.equal(await sok('kunde7@example.no'), 1);
    assert.equal(await sok('nummer kunde 26'), 1);
    assert.equal(await sok(refs[5].toLowerCase()), 1);
    assert.equal(await sok(refs[5].slice(-5)), 1);
    // % and _ are ordinary characters in a search
    assert.equal(await sok('100 %'), 1);
    assert.equal(await sok('ull_test'), 1);
    assert.equal(await sok('%%%'), 0);
    assert.equal(await sok("' OR 1=1 --"), 0);
  });

  // ---------------------------------------------------------------- Kundene

  test('kundesiden: henvendelser, ordrer og medlemskap finnes på e-postadressen', async () => {
    await send(KONTAKT);
    const { referanse } = (await send({ ...KONTAKT, beskrivelse: 'Nummer to' })).data;
    const ordre = (id, epostadresse, modus = 'live') =>
      sql(
        rot,
        `INSERT INTO cms_ordrer (stripe_okt, referanse, modus, levering, navn, epost, telefon, adresse, melding, linjer, total_ore, valuta, opprettet, endret)
         VALUES (?, ?, ?, 'sendt', 'Kari', ?, '', '', '', '[]', 49900, 'NOK', ?, ?)`,
        [id, `DP-${id}`, modus, epostadresse, new Date().toISOString(), new Date().toISOString()],
      );
    ordre('okt1', 'Kari@Example.no');
    ordre('okt2', 'en-annen@example.no');
    const uten = await henvendelse(referanse);
    assert.deepEqual(
      uten.ordrer.map((o) => [o.referanse, o.totalOre, o.levering]),
      [['DP-okt1', 49900, 'Sendt']],
    );
    assert.equal(uten.medlem, null);
    await nyttMedlem(klient(), rot, 'kari@example.no');
    const kunde = await hent('kunde', `&id=${uten.kunde.id}`);
    assert.equal(kunde.henvendelser.length, 2);
    assert.equal(kunde.medlem.navn, 'kari');
    assert.equal(kunde.medlem.bekreftet, true);
    assert.equal(kunde.medlem.betaling, 'ingen');
    assert.ok(!JSON.stringify(kunde).includes('passord'));
    const oversikt = (await hent('oversikt')).oversikt;
    assert.deepEqual(oversikt.salg, { ordrer: 2, sumOre: 99800, nye: 0 });
    assert.equal(oversikt.kunder.nye, 2);
  });

  test('kundeopplysninger kan rettes, men aldri til en adresse en annen kunde har', async () => {
    await send(KONTAKT);
    await send(IDE_BEDRIFT);
    const { kunder } = await hent('kunder');
    assert.deepEqual(kunder.map((k) => k.navn).sort(), ['Kari Nordmann', 'Per Hansen']);
    const kari = kunder.find((k) => k.navn === 'Kari Nordmann');
    sql(rot, "UPDATE cms_kontakter SET endret = '2026-01-01T00:00:00Z' WHERE id = ?", [kari.id]);
    const lagre = (felter, endret = '2026-01-01T00:00:00Z') =>
      post('kunde-lagre', { id: kari.id, endret, ...felter });
    assert.equal((await lagre({ epost: 'PER@fjord.example' })).status, 409);
    assert.equal((await lagre({ epost: 'ikke en adresse' })).status, 422);
    assert.equal((await lagre({ navn: '  ' })).status, 422);
    assert.equal((await lagre({ orgnr: '12' })).status, 422);
    assert.equal((await lagre({ kundetype: 'annet' })).status, 422);
    const ok = await lagre({
      navn: 'Kari Hansen',
      epost: 'Kari.Hansen@example.no',
      orgnr: '912 345 678',
      notat: 'Vil helst ringes.',
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.kunde.epost, 'kari.hansen@example.no');
    assert.equal(ok.data.kunde.orgnr, '912345678');
    assert.equal(ok.data.kunde.notat, 'Vil helst ringes.');
    assert.equal((await lagre({ navn: 'Fra en gammel fane' })).status, 409);
    assert.equal((await hent('kunder', '&sok=hansen')).treff, 2);
    assert.equal((await hent('kunder', '&sok=fjord')).treff, 1);
  });

  test('den som bare har sendt spam, står ikke i kundelisten', async () => {
    const { referanse } = (await send(KONTAKT)).data;
    const { henvendelse: h } = await henvendelse(referanse);
    await post('henvendelse-status', { id: h.id, status: 'spam', endret: h.endret });
    assert.equal((await hent('kunder')).treff, 0);
  });

  test('anonymisering fjerner alt om personen, og ordrene står', async () => {
    const { referanse } = (await send(IDE_BEDRIFT, { epost: 'feil', filer: [['privat.pdf', 'x']] })).data;
    const { henvendelse: h, kunde } = await henvendelse(referanse);
    await post('henvendelse-notat', { id: h.id, tekst: 'Per er hyggelig' });
    sql(
      rot,
      `INSERT INTO cms_ordrer (stripe_okt, referanse, modus, levering, navn, epost, telefon, adresse, melding, linjer, valuta, opprettet, endret)
       VALUES ('okt', 'DP-1', 'live', 'sendt', 'Per', ?, '', '', '', '[]', 'NOK', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`,
      [IDE_BEDRIFT.epost],
    );
    assert.equal((await post('kunde-anonymiser', { id: kunde.id })).status, 422);
    assert.equal((await post('kunde-anonymiser', { id: kunde.id, bekreft: true })).status, 200);
    const alt = JSON.stringify(
      ['cms_kontakter', 'cms_henvendelser', 'cms_henvendelse_logg'].map((t) =>
        sql(rot, `SELECT * FROM ${t}`),
      ),
    );
    for (const ord of ['Per', 'fjord', 'Fjord', 'brakett', 'privat', '900 00', '912345678'])
      assert.ok(!alt.includes(ord), `databasen inneholder fortsatt «${ord}»`);
    assert.equal(existsSync(mappe(h.id)), false);
    const etter = await henvendelse(referanse);
    assert.equal(etter.henvendelse.status, 'avsluttet');
    assert.equal(etter.kunde.navn, 'Anonymisert');
    assert.equal(etter.kunde.epost, null);
    assert.deepEqual(etter.ordrer, []);
    assert.equal(antall('cms_ordrer'), 1);
    assert.equal((await hent('kunder')).treff, 0);
    assert.equal(
      (await post('kunde-lagre', { id: kunde.id, endret: etter.kunde.endret, navn: 'x' })).status,
      422,
    );
    assert.equal((await post('henvendelse-varsle-igjen', { id: h.id })).status, 422);
    // the same person writes again: a new customer, with nothing from before
    const ny = await send(IDE_BEDRIFT);
    assert.notEqual((await henvendelse(ny.data.referanse)).kunde.id, kunde.id);
  });

  test('kunder uten kontakt på tre år vises og kan anonymiseres samlet; en ny ordre teller som kontakt', async () => {
    const ider = {};
    for (const navn of ['gammel', 'ordre', 'ny']) {
      const { referanse } = (await send({ ...KONTAKT, navn, epost: `${navn}@example.no` })).data;
      ider[navn] = (await henvendelse(referanse)).kunde.id;
    }
    gjorGammel(ider.gammel, '2023-01-01T00:00:00Z');
    gjorGammel(ider.ordre, '2023-01-01T00:00:00Z');
    sql(
      rot,
      `INSERT INTO cms_ordrer (stripe_okt, referanse, modus, levering, navn, epost, telefon, adresse, melding, linjer, valuta, opprettet, endret)
       VALUES ('okt', 'DP-1', 'live', 'sendt', 'x', 'Ordre@example.no', '', '', '', '[]', 'NOK', ?, ?)`,
      [new Date().toISOString(), new Date().toISOString()],
    );
    const liste = await hent('kunder');
    assert.equal(liste.treff, 3);
    assert.equal(liste.forfalt, 1);
    assert.equal(liste.lagringstid, 3);
    assert.deepEqual(
      (await hent('kunder', '&forfalt=1')).kunder.map((k) => k.navn),
      ['gammel'],
    );
    assert.equal((await post('crm-rydd', {})).status, 422);
    assert.deepEqual((await post('crm-rydd', { bekreft: true })).data, { antall: 1 });
    assert.equal((await hent('crm-tall')).tall.forfalt, 0);
    assert.equal((await hent('kunder')).treff, 2);
  });

  // ---------------------------------------------------------------- Ut og inn

  test('CSV: åpner riktig i Excel, uten spam, og en kunde kan ikke smugle inn en formel', async () => {
    await send({ ...KONTAKT, navn: '=HYPERLINK("http://ond.example")', telefon: '+47 900 00 000' });
    const { referanse } = (await send({ ...KONTAKT, epost: 'spam@example.no', beskrivelse: 'spamtekst' }))
      .data;
    const { henvendelse: h } = await henvendelse(referanse);
    await post('henvendelse-status', { id: h.id, status: 'spam', endret: h.endret });
    const svar = await admin.cms('crm-eksport');
    assert.equal(svar.status, 200);
    assert.match(svar.type, /text\/csv/);
    const csv = Buffer.from(svar.data).toString('utf8');
    assert.ok(csv.startsWith('\uFEFFReferanse;'));
    assert.match(csv, /"'=HYPERLINK/);
    assert.match(csv, /'\+47 900 00 000/);
    assert.match(csv, /;Ny;Print;Kontaktskjema;/);
    assert.ok(!csv.includes('spamtekst'));
    assert.equal(csv.trim().split('\r\n').length, 2);
  });

  test('sikkerhetskopien har med CRM-et, og gjenoppretting legger bare til det som mangler', async () => {
    const forste = (await send(KONTAKT)).data.referanse;
    const andre = (await send(IDE_BEDRIFT)).data.referanse;
    const { henvendelse: h1, kunde: k1 } = await henvendelse(forste);
    const { kunde: k2 } = await henvendelse(andre);
    await post('henvendelse-notat', { id: h1.id, tekst: 'Et notat' });
    const kopi = (await admin.cms('eksport')).data;
    assert.equal(kopi.tabeller.cms_kontakter.length, 2);
    assert.equal(kopi.tabeller.cms_henvendelser.length, 2);

    // work goes on after the backup, and one customer is anonymised
    await post('kunde-lagre', { id: k1.id, endret: k1.endret, navn: 'Kari Etterpå' });
    await post('kunde-anonymiser', { id: k2.id, bekreft: true });
    const tredje = (await send({ ...KONTAKT, beskrivelse: 'Etter kopien' })).data.referanse;
    const inn = await admin.cms('import', { kropp: kopi });
    assert.equal(inn.status, 200, JSON.stringify(inn.data));
    assert.equal(inn.data.antall.cms_kontakter, 0);
    assert.equal(inn.data.antall.cms_henvendelser, 0);
    assert.equal((await henvendelse(forste)).kunde.navn, 'Kari Etterpå');
    assert.equal((await henvendelse(tredje)).henvendelse.status, 'ny');
    assert.equal((await henvendelse(andre)).kunde.navn, 'Anonymisert');
    assert.ok(!JSON.stringify(sql(rot, 'SELECT * FROM cms_kontakter')).includes('fjord'));

    // an empty register (a new database): everything comes back, with notes
    for (const t of ['cms_henvendelse_logg', 'cms_henvendelser', 'cms_kontakter'])
      sql(rot, `DELETE FROM ${t}`);
    const tomt = await admin.cms('import', { kropp: kopi });
    assert.equal(tomt.data.antall.cms_kontakter, 2);
    assert.equal(tomt.data.antall.cms_henvendelser, 2);
    const tilbake = await henvendelse(forste);
    assert.equal(tilbake.kunde.id, k1.id);
    assert.ok(tilbake.logg.some((l) => l.tekst === 'Et notat'));

    // a backup from before the CRM leaves it alone; a damaged one changes nothing
    const uten = structuredClone(kopi);
    delete uten.tabeller.cms_kontakter;
    assert.equal((await admin.cms('import', { kropp: uten })).status, 200);
    assert.equal(antall('cms_kontakter'), 2);
    const skadet = structuredClone(kopi);
    skadet.tabeller.cms_kontakter = [{ id: 99, navn: 'uten adresse' }];
    assert.equal((await admin.cms('import', { kropp: skadet })).status, 422);
    assert.equal(antall('cms_henvendelser'), 2);
  });

  // ---------------------------------------------------------------- Oppgradering

  test('en database fra før CRM-et oppgraderes av den første henvendelsen, også når flere kommer samtidig', async () => {
    const tilbake = () => {
      for (const t of ['cms_henvendelse_logg', 'cms_henvendelser', 'cms_kontakter'])
        sql(rot, `DROP TABLE ${t}`);
      sql(rot, 'DELETE FROM cms_migrering WHERE versjon >= 5');
    };
    tilbake();
    const svar = await Promise.all(
      [1, 2, 3, 4].map((i) => send({ ...KONTAKT, epost: `samtidig${i}@example.no` })),
    );
    assert.deepEqual(
      svar.map((s) => s.status),
      [200, 200, 200, 200],
    );
    assert.equal(antall('cms_henvendelser'), 4);
    assert.equal(antall('cms_migrering'), 5);

    // cut off after the first table: the next request completes the step
    tilbake();
    sql(
      rot,
      mysql
        ? `CREATE TABLE cms_kontakter (id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, epost_norm VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL UNIQUE,
            navn VARCHAR(200) NOT NULL, telefon VARCHAR(64) NULL, kundetype VARCHAR(16) NULL, firma VARCHAR(200) NULL, orgnr VARCHAR(16) NULL, notat TEXT NULL,
            opprettet VARCHAR(32) NOT NULL, endret VARCHAR(32) NOT NULL, anonymisert VARCHAR(32) NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
        : `CREATE TABLE cms_kontakter (id INTEGER PRIMARY KEY AUTOINCREMENT, epost_norm VARCHAR(191) NOT NULL UNIQUE, navn VARCHAR(200) NOT NULL,
            telefon VARCHAR(64) NULL, kundetype VARCHAR(16) NULL, firma VARCHAR(200) NULL, orgnr VARCHAR(16) NULL, notat TEXT NULL,
            opprettet VARCHAR(32) NOT NULL, endret VARCHAR(32) NOT NULL, anonymisert VARCHAR(32) NULL)`,
    );
    assert.equal((await send(KONTAKT)).status, 200);
    assert.equal(antall('cms_henvendelser'), 1);
  });
});
