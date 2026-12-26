<?php
/**
 * A paid Stripe Checkout Session as Designporten's own order: the same facts
 * for the e-mail to Designporten and for the order list in Studio (orders
 * live in the CMS database, decision log 2026-10-15). Payment itself stays
 * with Stripe: no card data here, and refunds are made in Stripe's dashboard.
 */

declare(strict_types=1);

require_once __DIR__ . '/_stripe.php';
require_once __DIR__ . '/../_kjop.php';

/** Delivery states an order can have in Studio. Payment is Stripe's, not ours. */
const DP_ORDRE_LEVERING = [
    'ny' => 'Ny',
    'i_produksjon' => 'I produksjon',
    'klar' => 'Klar til henting/sending',
    'sendt' => 'Sendt',
    'levert' => 'Levert',
    'kansellert' => 'Kansellert',
];

function dp_ordre_adresse(?array $a): string
{
    $x = $a['address'] ?? null;
    if (!is_array($x)) return '';
    return implode("\n", array_filter([
        $a['name'] ?? null,
        $x['line1'] ?? null,
        $x['line2'] ?? null,
        trim(($x['postal_code'] ?? '') . ' ' . ($x['city'] ?? '')),
    ], fn($v) => is_string($v) && trim($v) !== ''));
}

/**
 * A line's name with the choices behind it: «Nøkkelring med navn (Farge: Lilla,
 * Materiale: PLA, Tekst: «Ola»)». Stripe only gives the name back; the choices
 * come from the session's metadata (dp_varer_til_metadata()), from the first
 * unused line for the same number of the same product. Kept in the name, so
 * every place that shows an order shows what to make. Same as navnMedValg()
 * in kasse.ts.
 */
function dp_ordre_navn(string $navn, int $antall, array &$varer): string
{
    $start = dp_varelinjestart($antall, $navn);
    foreach ($varer as $i => $v) {
        if (!str_starts_with($v, $start)) continue;
        unset($varer[$i]);
        return $navn . ' (' . substr($v, strlen($start)) . ')';
    }
    return $navn;
}

/**
 * The order from a Checkout Session and its line items (null when Stripe
 * could not list them; «varer» still says what was ordered, without amounts).
 * Every text is trimmed to a safe length.
 */
function dp_ordre_fra_okt(array $okt, ?array $varelinjer, bool $live): array
{
    $meta = is_array($okt['metadata'] ?? null) ? $okt['metadata'] : [];
    $kunde = is_array($okt['customer_details'] ?? null) ? $okt['customer_details'] : [];
    $adresse = $okt['collected_information']['shipping_details'] ?? $okt['shipping_details'] ?? null;
    $varer = array_map(fn($v) => dp_tekst($v, 500), dp_varer_fra_metadata($meta));
    $linjer = null;
    if (is_array($varelinjer)) {
        $linjer = [];
        $igjen = $varer;
        foreach (array_slice($varelinjer, 0, 100) as $l) {
            if (!is_array($l)) continue;
            $antall = max(1, (int) ($l['quantity'] ?? 1));
            $linjer[] = [
                'navn' => dp_ordre_navn(dp_tekst($l['description'] ?? 'Vare', 300), $antall, $igjen),
                'antall' => $antall,
                'belopOre' => (int) ($l['amount_total'] ?? 0),
            ];
        }
    }
    $intent = $okt['payment_intent'] ?? null;
    if (is_array($intent)) $intent = $intent['id'] ?? null;
    return [
        'stripeOkt' => (string) $okt['id'],
        'referanse' => dp_tekst($okt['client_reference_id'] ?? $okt['id'], 64),
        'modus' => $live ? 'live' : 'test',
        'betalingId' => is_string($intent) && preg_match('/^pi_[A-Za-z0-9_]{6,190}$/', $intent) ? $intent : null,
        'navn' => dp_tekst($meta['navn'] ?? '', 120) ?: dp_tekst($kunde['name'] ?? '', 120) ?: 'Kunde',
        'epost' => dp_tekst($kunde['email'] ?? '', 200),
        'telefon' => dp_tekst($kunde['phone'] ?? '', 40) ?: dp_tekst($meta['telefon'] ?? '', 40),
        'adresse' => dp_tekst(dp_ordre_adresse(is_array($adresse) ? $adresse : null), 1000),
        'melding' => dp_tekst($meta['melding'] ?? '', 4000),
        'linjer' => $linjer,
        'varer' => $varer,
        'fraktOre' => isset($okt['shipping_cost']['amount_total']) ? (int) $okt['shipping_cost']['amount_total'] : null,
        'totalOre' => isset($okt['amount_total']) ? (int) $okt['amount_total'] : null,
        'valuta' => strtoupper(dp_tekst($okt['currency'] ?? 'nok', 8)) ?: 'NOK',
    ];
}

/** The goods as lines of text: «1 × Vase (Farge: Lilla, Materiale: PLA) – 249 kr». */
function dp_ordre_varer(array $o, string $utenLinjer): array
{
    if (is_array($o['linjer'])) {
        return array_map(fn($l) => $l['antall'] . ' × ' . $l['navn'] . ' – ' . dp_butikk_kroner($l['belopOre']), $o['linjer']);
    }
    return [...($o['varer'] ?? []), $utenLinjer];
}

/**
 * What the customer chose for delivery, in words. The session only holds the
 * price, so the shop's own list names it, when exactly one choice has it.
 */
function dp_ordre_frakt(array $o): string
{
    if ($o['fraktOre'] === null) return '';
    $pris = $o['fraktOre'] === 0 ? 'gratis' : dp_butikk_kroner($o['fraktOre']);
    $valg = array_values(array_filter(
        dp_katalog()['butikk']['frakt'] ?? [],
        fn($f) => is_array($f) && ($f['prisOre'] ?? null) === $o['fraktOre'],
    ));
    if (count($valg) !== 1) return dp_butikk_kroner($o['fraktOre']);
    $f = $valg[0];
    $dager = !empty($f['dagerMin']) && !empty($f['dagerMaks'])
        ? ', ' . ($f['dagerMin'] === $f['dagerMaks'] ? $f['dagerMin'] : "{$f['dagerMin']}–{$f['dagerMaks']}") . ' virkedager'
        : '';
    return "{$f['navn']}$dager – $pris";
}

/** The fields of the e-mail to Designporten about a paid order. */
function dp_ordre_epostfelt(array $o): array
{
    $varer = dp_ordre_varer($o, '(Varelinjene kunne ikke hentes. Se ordren i Stripe-dashbordet.)');
    return [
        ['Referanse', $o['referanse']],
        ['Navn', $o['navn']],
        ['E-post', $o['epost']],
        ['Telefon', $o['telefon']],
        ['Leveringsadresse', $o['adresse']],
        ['Melding', $o['melding']],
        ['Varer', dp_tekst(implode("\n", $varer), 20000)],
        ['Frakt', dp_ordre_frakt($o)],
        ['Totalt betalt', $o['totalOre'] !== null ? dp_butikk_kroner($o['totalOre']) : ''],
        ['Betaling', 'Betalt med kort via Stripe' . ($o['modus'] === 'live' ? '' : ' (TESTMODUS, ingen ekte penger)')
            . '. Stripe-økt: ' . $o['stripeOkt']],
    ];
}

/** E-mail the order to Designporten. Returns the delivery reference, or null when it was not sent. */
function dp_ordre_send(array $o): ?string
{
    $oppsett = dp_oppsett();
    if ($oppsett === null) return null;
    return dp_send($oppsett, "Betalt ordre {$o['referanse']} fra {$o['navn']}", dp_ordre_epostfelt($o), $o['epost'], []);
}

/**
 * What the customer can withdraw from in this order, for the confirmation:
 * the paragraphs, and whether the standard form belongs there. Goods with the
 * customer's own text are made for them alone and are excepted
 * (angrerettloven § 22), which the product page and the cart say before the
 * purchase too.
 */
function dp_ordre_angrerett(array $o): array
{
    $navn = is_array($o['linjer']) ? array_column($o['linjer'], 'navn') : ($o['varer'] ?? []);
    $medTekst = count(array_filter($navn, fn($n) => str_contains((string) $n, 'Tekst: «')));
    if ($navn && $medTekst === count($navn)) {
        return ['avsnitt' => [
            (count($navn) === 1 ? 'Varen i denne ordren lages' : 'Varene i denne ordren lages')
                . ' med din egen tekst, bare til deg. Derfor kan du ikke angre på kjøpet. Er det noe feil med varen, gjelder det som står under.',
        ], 'skjema' => false];
    }
    $avsnitt = [
        'Du kan angre i 14 dager, regnet fra dagen etter at du fikk varen. Du trenger ikke å si hvorfor.',
        'Slik gjør du det: Svar på denne e-posten og skriv at du vil angre, eller bruk skjemaet nederst. Det holder at du sender '
            . 'meldingen før fristen er ute. Send så varen tilbake til adressen over, senest 14 dager etter at du sa fra. '
            . 'Det betaler du selv.',
        'Du får tilbake det du betalte for varen og for å få den levert, senest 14 dager etter at vi fikk meldingen din. '
            . 'Vi kan vente med å betale til vi har fått varen, eller til du har vist at du har sendt den. Har du brukt varen mer '
            . 'enn du trengte for å se på den, kan vi trekke fra det den har tapt seg i verdi.',
    ];
    // some with text, or lines we could not read: say which goods the right does not cover
    if ($medTekst > 0 || !$navn) $avsnitt[] = 'Varer med din egen tekst lages bare til deg, og dem kan du ikke angre på.';
    return ['avsnitt' => $avsnitt, 'skjema' => true];
}

/**
 * The order confirmation to the customer, from Designporten's own address
 * («fra» in api/oppsett.php) with Designporten as Reply-To. Plain text, sent
 * once per order by the webhook, with the written information the law asks
 * for (_kjop.php). The payment receipt itself is Stripe's.
 * Returns true when it was handed over; false when there is no customer
 * address or no e-mail setup.
 */
function dp_ordre_bekreftelse(array $o): bool
{
    $oppsett = dp_oppsett();
    if ($oppsett === null || !preg_match(DP_EPOST, $o['epost'])) return false;

    $fornavn = trim(explode(' ', $o['navn'])[0] ?? '');
    $linjer = array_map(fn($l) => '  ' . $l, dp_ordre_varer($o, '(Se prisene i betalingskvitteringen.)'));
    $angrerett = dp_ordre_angrerett($o);
    $deler = [
        'Hei' . ($fornavn !== '' && $fornavn !== 'Kunde' ? ' ' . $fornavn : '') . ',',
        '',
        'Takk for bestillingen! Vi har mottatt betalingen, og ordren din er registrert hos Designporten.',
        '',
        'Ordrenummer: ' . $o['referanse'],
        'Bestilt: ' . dp_kjop_dato(),
        '',
        'Varer:',
        ...$linjer,
    ];
    if ($o['fraktOre'] !== null) $deler[] = 'Levering: ' . dp_ordre_frakt($o);
    if ($o['totalOre'] !== null) $deler[] = 'Totalt betalt: ' . dp_butikk_kroner($o['totalOre']);
    if ($o['adresse'] !== '') array_push($deler, '', 'Leveringsadresse:', $o['adresse']);
    array_push(
        $deler,
        '',
        'Se over at alt stemmer, særlig farge, materiale og tekst. Er noe feil, svar på denne e-posten med en gang, '
            . 'så retter vi det før varen lages.',
        '',
        'Du hører fra oss når ordren er sendt eller klar til henting. Lurer du på noe i mellomtiden, svar på denne e-posten.',
        '',
        'Hilsen',
        'Designporten',
        DP_SELGER['nettsted'],
        '',
        '',
        dp_kjop_vilkar($angrerett['avsnitt'], $angrerett['skjema'] ? 'Ordrenummer: ' . $o['referanse'] : null, true),
    );
    if ($o['modus'] !== 'live') array_unshift($deler, '[TESTMODUS: ingen ekte penger er trukket]', '');
    $tekst = implode("\n", $deler) . "\n";

    $emne = 'Takk for bestillingen – ordre ' . $o['referanse'];
    if (PHP_SAPI === 'cli-server' && function_exists('dp_testmail')) {
        return dp_testmail('kunde-' . $o['referanse'], "Til: {$o['epost']}\nEmne: $emne\n\n$tekst", []);
    }
    $hoder = [
        'From: Designporten <' . dp_linje($oppsett['fra']) . '>',
        'Reply-To: ' . dp_linje($oppsett['fra']),
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    return dp_mail(
        dp_linje($o['epost']),
        mb_encode_mimeheader(dp_linje($emne), 'UTF-8', 'B'),
        chunk_split(base64_encode($tekst)),
        implode("\r\n", $hoder),
        (string) $oppsett['fra'],
    );
}
