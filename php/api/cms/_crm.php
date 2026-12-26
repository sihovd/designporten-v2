<?php
/**
 * The CRM in the CMS (docs/crm.md): customers, and the enquiries they send
 * through the site's forms. An enquiry is stored here before the visitor gets
 * a receipt (../_henvendelse.php), and joins one customer per e-mail address.
 *
 * Only administrators have the right `crm`. The audit log, the rate limits and
 * the PHP error log get references, status codes and hashes, never names,
 * addresses or texts: editors can read the audit log.
 */

declare(strict_types=1);

/** Where an enquiry is on its way to a deal (decision log 2026-12-03). The keys are stored; the texts may change. */
const CMS_HENVENDELSE_STATUSER = [
    'ny' => 'Ny',
    'i_dialog' => 'I dialog',
    'tilbud_sendt' => 'Tilbud sendt',
    'avtale' => 'Avtale',
    'avsluttet' => 'Avsluttet',
    'tapt' => 'Tapt',
    'spam' => 'Spam',
];
const CMS_HENVENDELSE_APNE = ['ny', 'i_dialog', 'tilbud_sendt', 'avtale'];
const CMS_HENVENDELSE_OMRADER = ['print' => 'Print', 'studio' => 'Studio'];
const CMS_HENVENDELSE_KILDER = [
    'ide' => 'Idéskjema',
    'kontakt' => 'Kontaktskjema',
    'studio-kontakt' => 'Kontaktskjema på Studio',
    'bestilling' => 'Bestillingsforespørsel',
];
/** What a visitor can choose in the calculator on /studio/. Kept in step with src/lib/studio/priser.ts by src/server/php.test.ts. */
const CMS_HENVENDELSE_KATEGORIER = [
    'bedriftsnettside' => 'Profesjonell bedriftsnettside',
    'interaktiv-nettside' => 'Kreativ interaktiv nettside',
    '3d-nettside' => 'Eksklusiv animert 3D-nettside',
    'produktkonfigurator' => 'Produktkonfigurator',
    '3d-konfigurator' => 'Avansert 3D-konfigurator',
    'webapplikasjon' => 'Skreddersydd webapplikasjon',
    'minispill' => 'Profiltilpasset minispill',
    '2d-spill' => 'Originalt 2D-spill',
    '3d-spill' => 'Originalt 3D-spill',
    'laeringsspill' => 'Større læringsspill',
];

/** Stored enquiries allowed per visitor address and per e-mail address: [number, seconds]. */
const CMS_CRM_PER_IP = [8, 600];
const CMS_CRM_PER_EPOST = [8, 3600];
/** Years after the last activity before a customer should be anonymised. */
const CMS_CRM_LAGRINGSTID_AR = 3;
const CMS_CRM_PER_SIDE = 25;
/** Days an enquiry's attachments stay on the server, and the room for all of them together. */
const CMS_CRM_FILDAGER = 30;
const CMS_CRM_MAKS_FILER_BYTE = 300 * 1024 * 1024;

function cms_crm_json(mixed $verdi): string
{
    return json_encode($verdi, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
}

/** The e-mail address as the customer key: trimmed and lower case, the same rule as member accounts. */
function cms_crm_epostnokkel(string $epost): string
{
    return mb_strtolower(trim($epost));
}

// ---------------------------------------------------------------- Receiving an enquiry

/**
 * The fingerprint that makes a submission count once: the form's random key
 * together with what was sent. A double click or a retry after a lost answer
 * is the same submission; a message the visitor has changed since is a new one.
 */
function cms_crm_avtrykk(array $h): ?string
{
    if (!preg_match('/^[A-Za-z0-9_-]{16,64}$/D', $h['nokkel'] ?? '')) return null;
    $filer = array_map(fn($v) => [$v['filnavn'], strlen($v['innhold'])], $h['vedlegg']);
    return hash('sha256', $h['nokkel'] . "\n" . cms_crm_json([$h['kilde'], $h['omrade'], $h['emne'], $h['felter'], $filer]));
}

/**
 * Stores one enquiry. Returns ['rad' => its row, 'gjentatt' => bool]; a repeated
 * submission gives the row that was stored the first time.
 *
 * $h: omrade, kilde, kategori, avsender [navn, epost, telefon, kundetype, firma, orgnr],
 * emne, melding, felter (the e-mail's [label, value] list), vedlegg [filnavn, type, innhold], nokkel.
 *
 * Throws CmsFeil 429 when too much has been sent, and anything else when it could not be stored.
 */
function cms_crm_motta(array $h): array
{
    $epost = cms_crm_epostnokkel($h['avsender']['epost']);
    if (mb_strlen($epost) > 191) throw new CmsFeil('E-postadressen er for lang for kunderegisteret.', 422);
    $avtrykk = cms_crm_avtrykk($h);
    $kjent = fn(): ?array => $avtrykk === null ? null : cms_en('SELECT * FROM cms_henvendelser WHERE idempotens = ?', [$avtrykk]);
    if ($rad = $kjent()) return ['rad' => $rad, 'gjentatt' => true];

    $grenser = [
        'henvendelse-ip:' . hash('sha256', cms_ip()) => [CMS_CRM_PER_IP, 'ti minutter'],
        'henvendelse-epost:' . hash('sha256', $epost) => [CMS_CRM_PER_EPOST, 'en time'],
    ];
    foreach ($grenser as $nokkel => [[$maks, $vindu], $vent]) {
        try {
            cms_begrens($nokkel, $maks, $vindu);
        } catch (CmsFeil) {
            throw new CmsFeil("Du har sendt mange meldinger på kort tid. Vent $vent og prøv igjen.", 429);
        }
    }

    for ($forsok = 1; ; $forsok++) {
        try {
            $id = cms_transaksjon(fn() => cms_crm_lagre($h, $epost, $avtrykk, dp_referanse()));
            break;
        } catch (PDOException $e) {
            // A parallel request stored the same submission first.
            if ($rad = $kjent()) return ['rad' => $rad, 'gjentatt' => true];
            // Worth another try: a reference that was taken (23…), a deadlock or a lock that timed out.
            $forbigaende = str_starts_with((string) $e->getCode(), '23') || in_array((int) ($e->errorInfo[1] ?? 0), [1205, 1213], true);
            if ($forsok >= 3 || !$forbigaende) throw $e;
        }
    }
    foreach (array_keys($grenser) as $nokkel) cms_registrer_forsok($nokkel);
    return ['rad' => cms_crm_rad($id), 'gjentatt' => false];
}

/** The customer and the enquiry, inside one transaction. Returns the enquiry's id. */
function cms_crm_lagre(array $h, string $epost, ?string $avtrykk, string $referanse): int
{
    $na = cms_na();
    $a = array_map(fn($v) => trim((string) $v) === '' ? null : trim((string) $v), $h['avsender']);
    $kunde = cms_crm_kunde_for($a, $epost, $na);
    $kategorier = array_values(array_intersect(array_keys(CMS_HENVENDELSE_KATEGORIER), explode(',', (string) $h['kategori'])));
    cms_kjor(
        "INSERT INTO cms_henvendelser (referanse, kontakt_id, omrade, kilde, kategori, status, emne, melding, data, vedlegg_navn, idempotens, varslet, opprettet, endret)
         VALUES (?, ?, ?, ?, ?, 'ny', ?, ?, ?, ?, ?, 0, ?, ?)",
        [
            $referanse, $kunde, $h['omrade'], $h['kilde'], $kategorier ? implode(',', $kategorier) : null,
            mb_substr($h['emne'], 0, 255),
            // TEXT holds 64 kB; the whole message is in `data` either way.
            mb_substr($h['melding'], 0, 16000),
            cms_crm_json(['felter' => $h['felter'], 'avsender' => $a]),
            cms_crm_json(array_map(fn($v) => ['navn' => $v['filnavn'], 'type' => $v['type'], 'storrelse' => strlen($v['innhold'])], $h['vedlegg'])),
            $avtrykk, $na, $na,
        ],
    );
    return (int) cms_db()->lastInsertId();
}

/**
 * The customer with this address, made when it is new. For a known customer
 * only empty fields are filled in: another name or phone number is shown on
 * the enquiry in the CRM and never overwrites what is there.
 */
function cms_crm_kunde_for(array $a, string $epost, string $na): int
{
    $sqlite = cms_driver(cms_db()) === 'sqlite';
    // One statement that also locks the row when a parallel request made it first.
    cms_kjor(
        ($sqlite ? 'INSERT OR IGNORE' : 'INSERT') . ' INTO cms_kontakter (epost_norm, navn, telefon, kundetype, firma, orgnr, opprettet, endret)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)' . ($sqlite ? '' : ' ON DUPLICATE KEY UPDATE id = id'),
        [$epost, $a['navn'], $a['telefon'], $a['kundetype'], $a['firma'], $a['orgnr'], $na, $na],
    );
    $k = cms_en('SELECT * FROM cms_kontakter WHERE epost_norm = ?', [$epost]);
    $sett = [];
    foreach (['telefon', 'kundetype', 'firma', 'orgnr'] as $felt) {
        if ($k[$felt] === null && $a[$felt] !== null) $sett[$felt] = $a[$felt];
    }
    // A private customer who now writes for a company.
    if (isset($sett['firma']) && $a['kundetype'] === 'bedrift') $sett['kundetype'] = 'bedrift';
    if ($sett) {
        $sett['endret'] = $na;
        cms_kjor('UPDATE cms_kontakter SET ' . implode(', ', array_map(fn($f) => "$f = ?", array_keys($sett))) . ' WHERE id = ?', [...array_values($sett), $k['id']]);
    }
    return (int) $k['id'];
}

// ---------------------------------------------------------------- Attachments

/**
 * Attachments go out with the e-mail and are also kept here for a while
 * (docs/crm.md): an e-mail the server has handed over can still be lost on its
 * way. The names a visitor chose are never used on disk.
 */
function cms_crm_filmappe(int $id): string
{
    return cms_datamappe() . '/henvendelser/' . $id;
}

/**
 * Removes the files that have been kept for CMS_CRM_FILDAGER days, and the
 * oldest ones before that when there is not room for $trenger more bytes.
 * Files whose e-mail has not gone out stay while the enquiry is open. There is
 * no cron on the host, so this runs with every new enquiry and when the list
 * is opened. Returns whether there is room.
 */
function cms_crm_rydd_filer(int $trenger = 0): bool
{
    $byte = [];
    foreach (glob(cms_datamappe() . '/henvendelser/*', GLOB_ONLYDIR) ?: [] as $mappe) {
        $byte[(int) basename($mappe)] = array_sum(array_map('filesize', glob("$mappe/*.bin") ?: []));
    }
    if ($byte) {
        ksort($byte);
        $rader = array_column(cms_alle('SELECT id, status, varslet, opprettet FROM cms_henvendelser WHERE id IN (' . implode(', ', array_keys($byte)) . ')'), null, 'id');
        $grense = gmdate('Y-m-d\TH:i:s\Z', time() - CMS_CRM_FILDAGER * 86400);
        foreach (array_keys($byte) as $id) {
            $rad = $rader[$id] ?? null;
            if ($rad !== null && !$rad['varslet'] && in_array($rad['status'], CMS_HENVENDELSE_APNE, true)) continue;
            if ($rad !== null && $rad['opprettet'] >= $grense && array_sum($byte) + $trenger <= CMS_CRM_MAKS_FILER_BYTE) continue;
            cms_crm_slett_filer($id);
            unset($byte[$id]);
        }
    }
    return array_sum($byte) + $trenger <= CMS_CRM_MAKS_FILER_BYTE;
}

/** Returns false when the files could not be kept (no room, or the folder is not writable). */
function cms_crm_behold_filer(int $id, array $vedlegg): bool
{
    $plass = cms_crm_rydd_filer(array_sum(array_map(fn($v) => strlen($v['innhold']), $vedlegg)));
    if (!$vedlegg) return true;
    $mappe = cms_crm_filmappe($id);
    $rot = dirname($mappe);
    if (!$plass || (!is_dir($mappe) && !@mkdir($mappe, 0750, true))) return false;
    // api/cms/.htaccess already closes data/; this holds if that file is ever lost.
    if (!is_file("$rot/.htaccess")) @file_put_contents("$rot/.htaccess", "Require all denied\n");
    foreach (array_values($vedlegg) as $nr => $v) {
        if (@file_put_contents("$mappe/$nr.bin", $v['innhold']) !== strlen($v['innhold'])) {
            cms_crm_slett_filer($id);
            return false;
        }
    }
    return true;
}

function cms_crm_slett_filer(int $id): void
{
    $mappe = cms_crm_filmappe($id);
    if (!is_dir($mappe)) return;
    foreach (glob("$mappe/*.bin") ?: [] as $fil) unlink($fil);
    rmdir($mappe);
}

/** An enquiry's attachments: name, type, size, and whether the file is still on the server. */
function cms_crm_vedlegg(array $rad): array
{
    $mappe = cms_crm_filmappe((int) $rad['id']);
    $ut = [];
    foreach (json_decode((string) $rad['vedlegg_navn'], true) ?: [] as $nr => $v) {
        $ut[] = ['navn' => (string) $v['navn'], 'type' => (string) $v['type'], 'storrelse' => (int) $v['storrelse'], 'finnes' => is_file("$mappe/$nr.bin")];
    }
    return $ut;
}

// ---------------------------------------------------------------- The e-mail to Designporten

/** The first notice about a new enquiry. Never throws: the enquiry is stored, and the visitor gets the receipt. */
function cms_crm_meld_fra(array $rad, array $vedlegg): void
{
    try {
        $beholdt = cms_crm_behold_filer((int) $rad['id'], $vedlegg);
        if (!cms_crm_varsle($rad, $vedlegg) && !$beholdt) {
            cms_crm_loggfor((int) $rad['id'], 'epost', 'Vedleggene kunne ikke tas vare på. Be kunden sende dem på nytt.', null);
        }
    } catch (Throwable $e) {
        error_log('Designporten CRM: varselet om ' . $rad['referanse'] . ' feilet (' . get_class($e) . ' ' . $e->getCode() . ')');
    }
}

/**
 * E-mails the enquiry to Designporten and notes on it how that went. Returns
 * false when the e-mail was not handed over; the enquiry then stands as «not
 * notified». $vedlegg: the files to attach, or null for the ones still kept here.
 */
function cms_crm_varsle(array $rad, ?array $vedlegg = null, ?array $aktor = null): bool
{
    $id = (int) $rad['id'];
    $data = json_decode((string) $rad['data'], true) ?: [];
    $felter = $data['felter'] ?? [];
    if ($vedlegg === null) {
        $vedlegg = [];
        $borte = 0;
        foreach (cms_crm_vedlegg($rad) as $nr => $v) {
            if ($v['finnes']) $vedlegg[] = ['filnavn' => $v['navn'], 'type' => $v['type'], 'innhold' => (string) file_get_contents(cms_crm_filmappe($id) . "/$nr.bin")];
            else $borte++;
        }
        if ($borte) $felter[] = ['Om vedleggene', 'Filene fulgte med det første varselet og ligger ikke lenger på serveren.'];
    }
    $felter[] = ['Åpne i kontrollrommet', dp_adresse('cms/#/henvendelser/' . $rad['referanse'])];

    $oppsett = dp_oppsett();
    $sendt = false;
    if ($oppsett !== null) {
        try {
            $sendt = dp_send($oppsett, $rad['emne'], $felter, (string) ($data['avsender']['epost'] ?? ''), $vedlegg, $rad['referanse']) !== null;
        } catch (Throwable $e) {
            error_log('Designporten CRM: varselet om ' . $rad['referanse'] . ' feilet (' . get_class($e) . ')');
        }
    }
    $tekst = $sendt ? 'Varsel sendt på e-post' : ($oppsett === null ? 'Varselet ble ikke sendt: e-post er ikke satt opp' : 'Varselet kunne ikke sendes');
    cms_crm_loggfor($id, 'epost', $tekst, $aktor);
    if ($sendt) cms_kjor('UPDATE cms_henvendelser SET varslet = 1 WHERE id = ?', [$id]);
    return $sendt;
}

// ---------------------------------------------------------------- Rows and output

function cms_crm_rad(int $id): array
{
    $r = cms_en('SELECT * FROM cms_henvendelser WHERE id = ?', [$id]);
    if (!$r) throw new CmsFeil('Fant ikke henvendelsen.', 404);
    return $r;
}

function cms_crm_kunderad(int $id): array
{
    $r = cms_en('SELECT * FROM cms_kontakter WHERE id = ?', [$id]);
    if (!$r) throw new CmsFeil('Fant ikke kunden.', 404);
    return $r;
}

/** What has happened with an enquiry: notes, status changes («fra>til»), who has it, e-mails. */
function cms_crm_loggfor(int $id, string $type, string $tekst, ?array $aktor): void
{
    cms_kjor('INSERT INTO cms_henvendelse_logg (henvendelse_id, type, tekst, aktor_id, opprettet) VALUES (?, ?, ?, ?, ?)',
        [$id, $type, $tekst, $aktor['id'] ?? null, cms_na()]);
}

function cms_crm_kunde_ut(array $k): array
{
    return [
        'id' => (int) $k['id'], 'navn' => $k['navn'], 'epost' => $k['anonymisert'] === null ? $k['epost_norm'] : null,
        'telefon' => $k['telefon'], 'kundetype' => $k['kundetype'], 'firma' => $k['firma'], 'orgnr' => $k['orgnr'],
        'notat' => $k['notat'], 'opprettet' => $k['opprettet'], 'endret' => $k['endret'], 'anonymisert' => $k['anonymisert'],
    ];
}

/** One line in a list. `k_*` are the customer's columns when the query joined them. */
function cms_crm_linje(array $r): array
{
    $melding = trim((string) $r['melding']);
    return [
        'id' => (int) $r['id'], 'referanse' => $r['referanse'], 'kundeId' => (int) $r['kontakt_id'],
        'navn' => $r['k_navn'] ?? null, 'firma' => $r['k_firma'] ?? null,
        'omrade' => $r['omrade'], 'kilde' => $r['kilde'],
        'kategorier' => $r['kategori'] === null ? [] : explode(',', $r['kategori']),
        'status' => $r['status'], 'tildelt' => $r['tildelt'] === null ? null : (int) $r['tildelt'],
        'emne' => $r['emne'], 'utdrag' => mb_substr((string) preg_replace('/\s+/u', ' ', $melding), 0, 220),
        'antallVedlegg' => count(json_decode((string) $r['vedlegg_navn'], true) ?: []),
        'varslet' => (bool) $r['varslet'], 'opprettet' => $r['opprettet'], 'endret' => $r['endret'],
    ];
}

/** Everything about one enquiry: what was sent, the customer, the history and what else the customer has with us. */
function cms_crm_detalj(array $rad): array
{
    $k = cms_crm_kunderad((int) $rad['kontakt_id']);
    $data = json_decode((string) $rad['data'], true) ?: [];
    $navn = cms_brukernavn();
    return [
        'henvendelse' => cms_crm_linje($rad + ['k_navn' => $k['navn'], 'k_firma' => $k['firma']]) + [
            'felter' => $data['felter'] ?? [], 'avsender' => (object) ($data['avsender'] ?? []), 'vedlegg' => cms_crm_vedlegg($rad),
            'filerTil' => gmdate('Y-m-d\TH:i:s\Z', strtotime($rad['opprettet']) + CMS_CRM_FILDAGER * 86400),
        ],
        'kunde' => cms_crm_kunde_ut($k),
        'logg' => array_map(fn($l) => [
            'id' => (int) $l['id'], 'type' => $l['type'], 'tekst' => $l['tekst'],
            'av' => $l['aktor_id'] === null ? null : ($navn[(int) $l['aktor_id']] ?? null), 'tid' => $l['opprettet'],
        ], cms_alle('SELECT * FROM cms_henvendelse_logg WHERE henvendelse_id = ? ORDER BY id DESC', [$rad['id']])),
        'andre' => array_map('cms_crm_linje', cms_alle('SELECT * FROM cms_henvendelser WHERE kontakt_id = ? AND id <> ? ORDER BY id DESC LIMIT 20', [$rad['kontakt_id'], $rad['id']])),
        'ordrer' => cms_crm_ordrer($k),
        'medlem' => cms_crm_medlem($k),
    ];
}

/** The customer's paid orders, found by e-mail address (docs/crm.md: looked up, never copied). */
function cms_crm_ordrer(array $k): array
{
    if ($k['anonymisert'] !== null) return [];
    $rader = cms_alle('SELECT id, referanse, modus, levering, epost, total_ore, opprettet FROM cms_ordrer WHERE LOWER(epost) = ? ORDER BY id DESC LIMIT 50', [$k['epost_norm']]);
    // The database may treat «å» and «a» as the same letter; the customer key does not.
    $rader = array_filter($rader, fn($o) => cms_crm_epostnokkel((string) $o['epost']) === $k['epost_norm']);
    return array_map(fn($o) => [
        'id' => (int) $o['id'], 'referanse' => $o['referanse'], 'modus' => $o['modus'],
        'levering' => DP_ORDRE_LEVERING[$o['levering']] ?? $o['levering'],
        'totalOre' => $o['total_ore'] === null ? null : (int) $o['total_ore'], 'opprettet' => $o['opprettet'],
    ], array_values($rader));
}

/** The customer's member account through the account module's contract, or null (also when it cannot be asked). */
function cms_crm_medlem(array $k): ?array
{
    $fil = dirname(__DIR__) . '/konto/_grensesnitt.php';
    if ($k['anonymisert'] !== null || !is_file($fil)) return null;
    try {
        require_once $fil;
        // The account part can be uploaded on its own; an older one does not have the lookup.
        return function_exists('konto_medlem_etter_epost') ? konto_medlem_etter_epost($k['epost_norm']) : null;
    } catch (Throwable $e) {
        error_log('Designporten CRM: kontodelen svarte ikke (' . get_class($e) . ')');
        return null;
    }
}

// ---------------------------------------------------------------- Lists and numbers

/**
 * The conditions for a search: every word must be found somewhere in the given
 * columns. A reference (DP-20261226-AB12C) is only found from its start or by
 * its last part, so a number in a search does not match its date.
 */
function cms_crm_sok(string $sok, array $kolonner, ?string $referanse = null): array
{
    $felt = array_map(fn($k) => [$k, '%', '%'], $kolonner);
    if ($referanse !== null) array_push($felt, [$referanse, '', '%'], [$referanse, '%-', '']);
    $hvor = [];
    $verdier = [];
    foreach (array_slice(preg_split('/\s+/u', mb_strtolower(trim($sok)), -1, PREG_SPLIT_NO_EMPTY) ?: [], 0, 6) as $ord) {
        $hvor[] = '(' . implode(' OR ', array_map(fn($f) => "$f[0] LIKE ? ESCAPE '!'", $felt)) . ')';
        $ord = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $ord);
        foreach ($felt as [, $foran, $bak]) $verdier[] = $foran . $ord . $bak;
    }
    return [$hvor, $verdier];
}

function cms_crm_side(int $treff): array
{
    $sider = max(1, (int) ceil($treff / CMS_CRM_PER_SIDE));
    $side = min($sider, max(1, (int) ($_GET['side'] ?? 1)));
    return [$side, $sider, ' LIMIT ' . CMS_CRM_PER_SIDE . ' OFFSET ' . ($side - 1) * CMS_CRM_PER_SIDE];
}

function cms_crm_henvendelser(string $status, string $omrade, string $sok): array
{
    [$hvor, $verdier] = cms_crm_sok($sok, ['h.emne', 'h.melding', 'k.navn', 'k.epost_norm', 'k.firma', 'k.telefon', "REPLACE(k.telefon, ' ', '')"], 'h.referanse');
    if (isset(CMS_HENVENDELSE_OMRADER[$omrade])) {
        $hvor[] = 'h.omrade = ?';
        $verdier[] = $omrade;
    }
    $fra = ' FROM cms_henvendelser h JOIN cms_kontakter k ON k.id = h.kontakt_id';
    $alle = $hvor ? ' WHERE ' . implode(' AND ', $hvor) : '';
    $antall = array_fill_keys(array_keys(CMS_HENVENDELSE_STATUSER), 0);
    foreach (cms_alle("SELECT h.status AS status, COUNT(*) AS n$fra$alle GROUP BY h.status", $verdier) as $r) $antall[$r['status']] = (int) $r['n'];

    // Spam is only shown when it is asked for.
    $vis = match (true) {
        isset(CMS_HENVENDELSE_STATUSER[$status]) => [$status],
        $status === 'alle' => array_values(array_diff(array_keys(CMS_HENVENDELSE_STATUSER), ['spam'])),
        default => CMS_HENVENDELSE_APNE,
    };
    $hvor[] = 'h.status IN (' . implode(', ', array_fill(0, count($vis), '?')) . ')';
    [$side, $sider, $grense] = cms_crm_side($treff = array_sum(array_intersect_key($antall, array_flip($vis))));
    $rader = cms_alle("SELECT h.*, k.navn AS k_navn, k.firma AS k_firma$fra WHERE " . implode(' AND ', $hvor) . " ORDER BY h.id DESC$grense", [...$verdier, ...$vis]);
    return ['henvendelser' => array_map('cms_crm_linje', $rader), 'antall' => $antall, 'treff' => $treff, 'side' => $side, 'sider' => $sider];
}

/** The choices the admin needs beside the lists. */
function cms_crm_valg(): array
{
    return [
        'statuser' => CMS_HENVENDELSE_STATUSER, 'apne' => CMS_HENVENDELSE_APNE, 'omrader' => CMS_HENVENDELSE_OMRADER,
        'kilder' => CMS_HENVENDELSE_KILDER, 'kategorier' => CMS_HENVENDELSE_KATEGORIER,
        'ansvarlige' => array_map(fn($b) => ['id' => (int) $b['id'], 'navn' => $b['navn']],
            cms_alle("SELECT id, navn FROM cms_brukere WHERE rolle = 'admin' AND aktiv = 1 ORDER BY navn, id")),
    ];
}

/** Customers with no enquiry, order or change for CMS_CRM_LAGRINGSTID_AR years, as an SQL condition on `k`. */
function cms_crm_forfalt(): array
{
    $grense = gmdate('Y-m-d\TH:i:s\Z', strtotime('-' . CMS_CRM_LAGRINGSTID_AR . ' years'));
    return ['k.anonymisert IS NULL AND k.endret < ?
        AND NOT EXISTS (SELECT 1 FROM cms_henvendelser h WHERE h.kontakt_id = k.id AND h.endret >= ?)
        AND NOT EXISTS (SELECT 1 FROM cms_ordrer o WHERE LOWER(o.epost) = k.epost_norm AND o.opprettet >= ?)', [$grense, $grense, $grense]];
}

function cms_crm_kunder(string $sok, bool $forfalt): array
{
    [$hvor, $verdier] = cms_crm_sok($sok, ['k.navn', 'k.epost_norm', 'k.firma', 'k.orgnr', 'k.telefon', "REPLACE(k.telefon, ' ', '')"]);
    $hvor[] = 'k.anonymisert IS NULL';
    // Someone who has only sent spam is not a customer.
    $hvor[] = "(NOT EXISTS (SELECT 1 FROM cms_henvendelser h WHERE h.kontakt_id = k.id)
        OR EXISTS (SELECT 1 FROM cms_henvendelser h WHERE h.kontakt_id = k.id AND h.status <> 'spam'))";
    [$gammel, $gammelVerdier] = cms_crm_forfalt();
    if ($forfalt) {
        $hvor[] = $gammel;
        array_push($verdier, ...$gammelVerdier);
    }
    $betingelse = ' FROM cms_kontakter k WHERE ' . implode(' AND ', $hvor);
    $treff = (int) cms_en("SELECT COUNT(*) AS n$betingelse", $verdier)['n'];
    [$side, $sider, $grense] = cms_crm_side($treff);
    $rader = cms_alle("SELECT k.*,
        (SELECT COUNT(*) FROM cms_henvendelser h WHERE h.kontakt_id = k.id AND h.status <> 'spam') AS antall,
        (SELECT MAX(h.opprettet) FROM cms_henvendelser h WHERE h.kontakt_id = k.id AND h.status <> 'spam') AS siste
        $betingelse ORDER BY siste DESC, k.id DESC$grense", $verdier);
    return [
        'kunder' => array_map(fn($k) => cms_crm_kunde_ut($k) + ['antall' => (int) $k['antall'], 'siste' => $k['siste']], $rader),
        'treff' => $treff, 'side' => $side, 'sider' => $sider, 'forfalt' => cms_crm_tall()['forfalt'], 'lagringstid' => CMS_CRM_LAGRINGSTID_AR,
    ];
}

/** The numbers for the overview and the menu. */
function cms_crm_tall(): array
{
    $apne = "'" . implode("', '", CMS_HENVENDELSE_APNE) . "'";
    $r = cms_en("SELECT SUM(CASE WHEN status = 'ny' THEN 1 ELSE 0 END) AS nye,
        SUM(CASE WHEN status = 'ny' AND varslet = 0 THEN 1 ELSE 0 END) AS uvarslet,
        SUM(CASE WHEN status IN ($apne) THEN 1 ELSE 0 END) AS apne FROM cms_henvendelser");
    [$gammel, $verdier] = cms_crm_forfalt();
    return [
        'nye' => (int) $r['nye'], 'apne' => (int) $r['apne'], 'ikkeVarslet' => (int) $r['uvarslet'],
        'forfalt' => (int) cms_en("SELECT COUNT(*) AS n FROM cms_kontakter k WHERE $gammel", $verdier)['n'],
    ];
}

// ---------------------------------------------------------------- Changes

/** Changes an enquiry, only when it still is the version the caller saw. Runs inside a transaction. */
function cms_crm_endre(int $id, array $sett, mixed $sistSett): void
{
    // Read again with the row locked (SQLite holds its one write lock already).
    $laas = cms_driver(cms_db()) === 'sqlite' ? '' : ' FOR UPDATE';
    $endret = cms_en("SELECT endret FROM cms_henvendelser WHERE id = ?$laas", [$id])['endret'] ?? null;
    if ($endret === null || $endret !== $sistSett) throw new CmsFeil('Henvendelsen er endret i mellomtiden. Se den nye versjonen og prøv igjen.', 409);
    $sett['endret'] = cms_na();
    cms_kjor('UPDATE cms_henvendelser SET ' . implode(', ', array_map(fn($f) => "$f = ?", array_keys($sett))) . ' WHERE id = ?', [...array_values($sett), $id]);
}

function cms_crm_notattekst(mixed $v): string
{
    if (!is_string($v) || !mb_check_encoding($v, 'UTF-8')) throw new CmsFeil('Notatet må være tekst.', 422);
    $v = trim(str_replace(["\r\n", "\r"], "\n", $v));
    if ($v === '') throw new CmsFeil('Skriv et notat først.', 422);
    if (mb_strlen($v) > 4000) throw new CmsFeil('Notatet kan ha høyst 4000 tegn.', 422);
    return $v;
}

/** Saves the customer's own details. Returns the names of the fields that changed. */
function cms_crm_lagre_kunde(array $k, array $inn): array
{
    if ($k['anonymisert'] !== null) throw new CmsFeil('Kunden er anonymisert og kan ikke endres.', 422);
    if (($inn['endret'] ?? null) !== $k['endret']) throw new CmsFeil('Kunden er endret i mellomtiden. Se den nye versjonen og prøv igjen.', 409);
    $tekst = function (string $felt, int $maks, string $navn) use ($inn): ?string {
        $v = $inn[$felt];
        if ($v !== null && (!is_string($v) || !mb_check_encoding($v, 'UTF-8'))) throw new CmsFeil("$navn må være tekst.", 422);
        $v = trim((string) $v);
        if (mb_strlen($v) > $maks) throw new CmsFeil("$navn kan ha høyst $maks tegn.", 422);
        return $v === '' ? null : $v;
    };
    $sett = [];
    if (array_key_exists('navn', $inn)) $sett['navn'] = $tekst('navn', 200, 'Navnet') ?? throw new CmsFeil('Skriv et navn.', 422);
    if (array_key_exists('epost', $inn)) {
        $epost = cms_crm_epostnokkel((string) $tekst('epost', 191, 'E-postadressen'));
        if (!preg_match(DP_EPOST, $epost)) throw new CmsFeil('Skriv en gyldig e-postadresse.', 422);
        $sett['epost_norm'] = $epost;
    }
    if (array_key_exists('telefon', $inn)) $sett['telefon'] = $tekst('telefon', 40, 'Telefonnummeret');
    if (array_key_exists('kundetype', $inn)) {
        if (!in_array($inn['kundetype'], ['privat', 'bedrift', null], true)) throw new CmsFeil('Ukjent kundetype.', 422);
        $sett['kundetype'] = $inn['kundetype'];
    }
    if (array_key_exists('firma', $inn)) $sett['firma'] = $tekst('firma', 200, 'Firmanavnet');
    if (array_key_exists('orgnr', $inn)) {
        $orgnr = preg_replace('/\s/u', '', (string) $tekst('orgnr', 20, 'Organisasjonsnummeret'));
        if ($orgnr !== '' && !preg_match('/^\d{9}$/D', (string) $orgnr)) throw new CmsFeil('Organisasjonsnummeret har ni siffer.', 422);
        $sett['orgnr'] = $orgnr === '' ? null : $orgnr;
    }
    if (array_key_exists('notat', $inn)) $sett['notat'] = $tekst('notat', 4000, 'Notatet');

    $sett = array_filter($sett, fn($v, $f) => $v !== $k[$f], ARRAY_FILTER_USE_BOTH);
    if (!$sett) return [];
    $endret = array_keys($sett);
    $sett['endret'] = cms_na();
    try {
        cms_kjor('UPDATE cms_kontakter SET ' . implode(', ', array_map(fn($f) => "$f = ?", array_keys($sett))) . ' WHERE id = ?', [...array_values($sett), $k['id']]);
    } catch (PDOException $e) {
        if (!str_starts_with((string) $e->getCode(), '23')) throw $e;
        throw new CmsFeil('En annen kunde har allerede denne e-postadressen.', 409);
    }
    return $endret;
}

/**
 * Removes everything that tells who the customer is, in the register, on every
 * enquiry, in the notes and among the kept files. The references, areas,
 * statuses and dates stay, so the history still adds up. Paid orders are
 * accounting records and are not touched.
 */
function cms_crm_anonymiser(int $id): void
{
    $ider = cms_transaksjon(function () use ($id): array {
        $na = cms_na();
        cms_kjor("UPDATE cms_kontakter SET epost_norm = ?, navn = 'Anonymisert', telefon = NULL, kundetype = NULL, firma = NULL,
            orgnr = NULL, notat = NULL, endret = ?, anonymisert = ? WHERE id = ?", ['anonym-' . $id, $na, $na, $id]);
        $ider = array_map(fn($r) => (int) $r['id'], cms_alle('SELECT id FROM cms_henvendelser WHERE kontakt_id = ?', [$id]));
        foreach ($ider as $h) cms_kjor("UPDATE cms_henvendelse_logg SET tekst = '' WHERE henvendelse_id = ? AND type = 'notat'", [$h]);
        $apne = "'" . implode("', '", CMS_HENVENDELSE_APNE) . "'";
        cms_kjor("UPDATE cms_henvendelser SET emne = 'Anonymisert henvendelse', melding = '', data = ?, vedlegg_navn = '[]', idempotens = NULL,
            status = CASE WHEN status IN ($apne) THEN 'avsluttet' ELSE status END, endret = ? WHERE kontakt_id = ?",
            [cms_crm_json(['felter' => [], 'avsender' => (object) []]), $na, $id]);
        return $ider;
    });
    foreach ($ider as $h) cms_crm_slett_filer($h);
}

// ---------------------------------------------------------------- Export

/** One spreadsheet cell. A text that starts like a formula is marked as text, so a visitor can never run one in Excel. */
function cms_crm_celle(mixed $v): string
{
    $v = (string) $v;
    return $v !== '' && str_contains("=+-@\t\r", $v[0]) ? "'" . $v : $v;
}

/** Every enquiry except spam as CSV for Excel (semicolons, UTF-8 with BOM). */
function cms_crm_eksport(array $aktor): never
{
    $rader = cms_alle("SELECT h.*, k.navn AS k_navn, k.epost_norm, k.telefon, k.kundetype, k.firma AS k_firma, k.orgnr, k.anonymisert
        FROM cms_henvendelser h JOIN cms_kontakter k ON k.id = h.kontakt_id WHERE h.status <> 'spam' ORDER BY h.id");
    cms_logg($aktor, 'crm.eksport', null, null, ['antall' => count($rader)]);
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="designporten-henvendelser-' . gmdate('Ymd') . '.csv"');
    $ut = fopen('php://output', 'w');
    fwrite($ut, "\u{FEFF}");
    $linje = fn(array $celler) => fputcsv($ut, array_map('cms_crm_celle', $celler), ';', '"', '', "\r\n");
    $oslo = new DateTimeZone('Europe/Oslo');
    $tid = fn(string $v) => (new DateTimeImmutable($v))->setTimezone($oslo)->format('Y-m-d H:i');
    $linje(['Referanse', 'Mottatt', 'Sist endret', 'Status', 'Område', 'Skjema', 'Gjelder', 'Navn', 'E-post', 'Telefon', 'Kundetype', 'Firma', 'Org.nr.', 'Emne', 'Melding', 'Vedlegg']);
    foreach ($rader as $r) {
        $linje([
            $r['referanse'], $tid($r['opprettet']), $tid($r['endret']), CMS_HENVENDELSE_STATUSER[$r['status']] ?? $r['status'],
            CMS_HENVENDELSE_OMRADER[$r['omrade']] ?? $r['omrade'], CMS_HENVENDELSE_KILDER[$r['kilde']] ?? $r['kilde'],
            implode(', ', array_map(fn($k) => CMS_HENVENDELSE_KATEGORIER[$k] ?? $k, array_filter(explode(',', (string) $r['kategori'])))),
            $r['k_navn'], $r['anonymisert'] === null ? $r['epost_norm'] : '', $r['telefon'], ucfirst((string) $r['kundetype']), $r['k_firma'], $r['orgnr'],
            $r['emne'], $r['melding'], implode(', ', array_column(json_decode((string) $r['vedlegg_navn'], true) ?: [], 'navn')),
        ]);
    }
    exit;
}

// ---------------------------------------------------------------- Routes

function cms_crm_rute(string $r): void
{
    $svar_med = fn(int $id): never => cms_svar(cms_crm_detalj(cms_crm_rad($id)));

    if ($r === 'crm-tall') {
        cms_metode('GET');
        cms_krev('crm');
        cms_svar(['tall' => cms_crm_tall()]);
    }
    if ($r === 'henvendelser') {
        cms_metode('GET');
        cms_krev('crm');
        cms_crm_rydd_filer();
        cms_svar(cms_crm_henvendelser((string) ($_GET['status'] ?? 'apne'), (string) ($_GET['omrade'] ?? ''), mb_substr((string) ($_GET['sok'] ?? ''), 0, 200))
            + ['valg' => cms_crm_valg()]);
    }
    if ($r === 'henvendelse') {
        cms_metode('GET');
        cms_krev('crm');
        // By id from the list, or by reference from the link in the e-mail.
        $ref = (string) ($_GET['referanse'] ?? '');
        $rad = $ref !== '' ? cms_en('SELECT * FROM cms_henvendelser WHERE referanse = ?', [$ref]) : cms_crm_rad((int) ($_GET['id'] ?? 0));
        if (!$rad) throw new CmsFeil('Fant ikke henvendelsen.', 404);
        cms_svar(cms_crm_detalj($rad) + ['valg' => cms_crm_valg()]);
    }
    if ($r === 'henvendelse-fil') {
        cms_metode('GET');
        cms_krev('crm');
        $rad = cms_crm_rad((int) ($_GET['id'] ?? 0));
        $nr = (int) ($_GET['nr'] ?? -1);
        $v = cms_crm_vedlegg($rad)[$nr] ?? null;
        if (!$v || !$v['finnes']) throw new CmsFeil('Filen ligger ikke på serveren. Se etter den i e-posten.', 404);
        header('Content-Type: application/octet-stream');
        header("Content-Disposition: attachment; filename=\"vedlegg-$nr\"; filename*=UTF-8''" . rawurlencode($v['navn']));
        header('Content-Length: ' . $v['storrelse']);
        readfile(cms_crm_filmappe((int) $rad['id']) . "/$nr.bin");
        exit;
    }
    if ($r === 'henvendelse-status') {
        cms_metode('POST');
        $aktor = cms_krev('crm');
        $k = cms_kropp();
        $rad = cms_crm_rad((int) ($k['id'] ?? 0));
        $status = $k['status'] ?? null;
        if (!is_string($status) || !isset(CMS_HENVENDELSE_STATUSER[$status])) throw new CmsFeil('Ukjent status.', 422);
        if ($status !== $rad['status']) {
            cms_transaksjon(function () use ($rad, $status, $k, $aktor): void {
                cms_crm_endre((int) $rad['id'], ['status' => $status], $k['endret'] ?? null);
                cms_crm_loggfor((int) $rad['id'], 'status', $rad['status'] . '>' . $status, $aktor);
                cms_logg($aktor, 'henvendelse.status', $rad['referanse'], $rad['status'], $status);
            });
        }
        $svar_med((int) $rad['id']);
    }
    if ($r === 'henvendelse-tildel') {
        cms_metode('POST');
        $aktor = cms_krev('crm');
        $k = cms_kropp();
        $rad = cms_crm_rad((int) ($k['id'] ?? 0));
        $bruker = ($k['bruker'] ?? null) === null ? null
            : (cms_en("SELECT id, navn FROM cms_brukere WHERE id = ? AND rolle = 'admin' AND aktiv = 1", [(int) $k['bruker']])
                ?? throw new CmsFeil('Bare en administrator kan ha ansvar for en henvendelse.', 422));
        cms_transaksjon(function () use ($rad, $bruker, $k, $aktor): void {
            cms_crm_endre((int) $rad['id'], ['tildelt' => $bruker['id'] ?? null], $k['endret'] ?? null);
            cms_crm_loggfor((int) $rad['id'], 'ansvar', $bruker['navn'] ?? '', $aktor);
            cms_logg($aktor, 'henvendelse.ansvar', $rad['referanse'], null, null);
        });
        $svar_med((int) $rad['id']);
    }
    if ($r === 'henvendelse-notat') {
        cms_metode('POST');
        $aktor = cms_krev('crm');
        $k = cms_kropp();
        $rad = cms_crm_rad((int) ($k['id'] ?? 0));
        $tekst = cms_crm_notattekst($k['tekst'] ?? null);
        cms_transaksjon(function () use ($rad, $tekst, $aktor): void {
            cms_crm_loggfor((int) $rad['id'], 'notat', $tekst, $aktor);
            cms_kjor('UPDATE cms_henvendelser SET endret = ? WHERE id = ?', [cms_na(), $rad['id']]);
            cms_logg($aktor, 'henvendelse.notat', $rad['referanse'], null, null);
        });
        $svar_med((int) $rad['id']);
    }
    if ($r === 'henvendelse-notat-slett') {
        cms_metode('POST');
        $aktor = cms_krev('crm');
        $notat = cms_en("SELECT id, henvendelse_id FROM cms_henvendelse_logg WHERE id = ? AND type = 'notat'", [(int) (cms_kropp()['id'] ?? 0)]);
        if (!$notat) throw new CmsFeil('Fant ikke notatet.', 404);
        cms_kjor('DELETE FROM cms_henvendelse_logg WHERE id = ?', [$notat['id']]);
        cms_logg($aktor, 'henvendelse.notat-slett', cms_crm_rad((int) $notat['henvendelse_id'])['referanse'], null, null);
        $svar_med((int) $notat['henvendelse_id']);
    }
    if ($r === 'henvendelse-varsle-igjen') {
        cms_metode('POST');
        $aktor = cms_krev('crm');
        $rad = cms_crm_rad((int) (cms_kropp()['id'] ?? 0));
        if (cms_crm_kunderad((int) $rad['kontakt_id'])['anonymisert'] !== null) throw new CmsFeil('Kunden er anonymisert.', 422);
        cms_begrens('henvendelse-varsle:' . $aktor['id'], 20, 3600);
        cms_registrer_forsok('henvendelse-varsle:' . $aktor['id']);
        $sendt = cms_crm_varsle($rad, null, $aktor);
        cms_logg($aktor, 'henvendelse.varsle', $rad['referanse'], null, null, $sendt ? 'ok' : 'feilet');
        if (!$sendt) throw new CmsFeil('E-posten kunne ikke sendes. Se e-postoppsettet under Drift og sikkerhet.', 502);
        $svar_med((int) $rad['id']);
    }
    if ($r === 'kunder') {
        cms_metode('GET');
        cms_krev('crm');
        cms_svar(cms_crm_kunder(mb_substr((string) ($_GET['sok'] ?? ''), 0, 200), ($_GET['forfalt'] ?? '') === '1'));
    }
    if ($r === 'kunde' || $r === 'kunde-lagre') {
        $lagre = $r === 'kunde-lagre';
        cms_metode($lagre ? 'POST' : 'GET');
        $aktor = cms_krev('crm');
        $inn = $lagre ? cms_kropp() : $_GET;
        $k = cms_crm_kunderad((int) ($inn['id'] ?? 0));
        if ($lagre) {
            // Only the names of the fields go in the audit log, never what was in them.
            $endret = cms_crm_lagre_kunde($k, $inn);
            if ($endret) cms_logg($aktor, 'kunde.endre', 'Kunde ' . $k['id'], null, $endret);
            $k = cms_crm_kunderad((int) $k['id']);
        }
        cms_svar([
            'kunde' => cms_crm_kunde_ut($k),
            'henvendelser' => array_map('cms_crm_linje', cms_alle('SELECT * FROM cms_henvendelser WHERE kontakt_id = ? ORDER BY id DESC', [$k['id']])),
            'ordrer' => cms_crm_ordrer($k), 'medlem' => cms_crm_medlem($k), 'valg' => cms_crm_valg(),
        ]);
    }
    if ($r === 'kunde-anonymiser') {
        cms_metode('POST');
        $aktor = cms_krev('crm');
        $inn = cms_kropp();
        if (($inn['bekreft'] ?? null) !== true) throw new CmsFeil('Anonymiseringen må bekreftes.', 422);
        $k = cms_crm_kunderad((int) ($inn['id'] ?? 0));
        if ($k['anonymisert'] === null) {
            cms_crm_anonymiser((int) $k['id']);
            cms_logg($aktor, 'kunde.anonymiser', 'Kunde ' . $k['id'], null, null);
        }
        cms_svar(['ok' => true]);
    }
    if ($r === 'crm-rydd') {
        cms_metode('POST');
        $aktor = cms_krev('crm');
        if ((cms_kropp()['bekreft'] ?? null) !== true) throw new CmsFeil('Anonymiseringen må bekreftes.', 422);
        [$gammel, $verdier] = cms_crm_forfalt();
        $ider = array_map(fn($k) => (int) $k['id'], cms_alle("SELECT k.id FROM cms_kontakter k WHERE $gammel ORDER BY k.id LIMIT 500", $verdier));
        foreach ($ider as $id) cms_crm_anonymiser($id);
        if ($ider) cms_logg($aktor, 'kunde.anonymiser-gamle', null, null, ['antall' => count($ider)]);
        cms_svar(['antall' => count($ider)]);
    }
    if ($r === 'crm-eksport') {
        cms_metode('GET');
        cms_crm_eksport(cms_krev('crm'));
    }
}

// ---------------------------------------------------------------- Restore from a backup

const CMS_CRM_TABELLER = ['cms_kontakter', 'cms_henvendelser', 'cms_henvendelse_logg'];

/**
 * Puts back what is missing and changes nothing that is there: an old backup
 * must not undo work done since, and never bring back someone who has been
 * anonymised. A backup from before the CRM leaves it alone.
 */
function cms_crm_import(array $tabeller, array &$antall): void
{
    if (!is_array($tabeller['cms_kontakter'] ?? null)) return;
    $ny_rad = function (string $tabell, array $rad): int {
        cms_kjor("INSERT INTO $tabell (" . implode(', ', array_keys($rad)) . ') VALUES (' . implode(', ', array_fill(0, count($rad), '?')) . ')', array_values($rad));
        return (int) cms_db()->lastInsertId();
    };
    $plukk = function (mixed $rad, array $kolonner, array $pakrevd): array {
        foreach ($pakrevd as $p) if (!is_array($rad) || !is_scalar($rad[$p] ?? null)) throw new CmsFeil('Ugyldig rad i kunderegisteret i sikkerhetskopien.', 422);
        return array_combine($kolonner, array_map(fn($k) => $rad[$k] ?? null, $kolonner));
    };

    $kundeId = [];
    $antall['cms_kontakter'] = $antall['cms_henvendelser'] = 0;
    foreach ($tabeller['cms_kontakter'] as $r) {
        $rad = $plukk($r, ['epost_norm', 'navn', 'telefon', 'kundetype', 'firma', 'orgnr', 'notat', 'opprettet', 'endret', 'anonymisert'], ['id', 'epost_norm', 'navn', 'opprettet', 'endret']);
        $finnes = cms_en('SELECT id FROM cms_kontakter WHERE epost_norm = ?', [$rad['epost_norm']]);
        if ($finnes) {
            $kundeId[(int) $r['id']] = (int) $finnes['id'];
            continue;
        }
        $samme = cms_en('SELECT opprettet, anonymisert FROM cms_kontakter WHERE id = ?', [(int) $r['id']]);
        if ($samme && $samme['anonymisert'] !== null && $samme['opprettet'] === $rad['opprettet']) continue;
        // Keep the number when it is free, so this rule holds after the next restore too.
        $kundeId[(int) $r['id']] = $ny_rad('cms_kontakter', $samme ? $rad : ['id' => (int) $r['id']] + $rad);
        $antall['cms_kontakter']++;
    }

    $henvendelseId = [];
    foreach ((array) ($tabeller['cms_henvendelser'] ?? []) as $r) {
        $rad = $plukk($r, ['referanse', 'omrade', 'kilde', 'kategori', 'status', 'tildelt', 'emne', 'melding', 'data', 'vedlegg_navn', 'varslet', 'opprettet', 'endret'],
            ['id', 'kontakt_id', 'referanse', 'omrade', 'kilde', 'status', 'emne', 'melding', 'data', 'vedlegg_navn', 'opprettet', 'endret']);
        $kunde = $kundeId[(int) $r['kontakt_id']] ?? null;
        if ($kunde === null || cms_en('SELECT id FROM cms_henvendelser WHERE referanse = ?', [$rad['referanse']])) continue;
        $henvendelseId[(int) $r['id']] = $ny_rad('cms_henvendelser', ['kontakt_id' => $kunde, 'varslet' => (int) $rad['varslet']] + $rad);
        $antall['cms_henvendelser']++;
    }
    foreach ((array) ($tabeller['cms_henvendelse_logg'] ?? []) as $r) {
        $rad = $plukk($r, ['type', 'tekst', 'aktor_id', 'opprettet'], ['henvendelse_id', 'type', 'tekst', 'opprettet']);
        $henvendelse = $henvendelseId[(int) $r['henvendelse_id']] ?? null;
        if ($henvendelse !== null) $ny_rad('cms_henvendelse_logg', ['henvendelse_id' => $henvendelse] + $rad);
    }
}
