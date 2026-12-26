<?php
/**
 * What a customer must have in writing with every purchase (angrerettloven
 * § 18): who the seller is, the right of withdrawal, the standard form and
 * how to complain. It stands in the e-mail itself, because a link to a page
 * that can change is not enough. Used by the shop's order confirmation
 * (stripe/_ordre.php) and the welcome to a Skaper subscriber
 * (konto/_abonnement.php).
 *
 * The seller is the same as in src/lib/kontakt.ts (a unit test keeps them in
 * step), and the promises are those of /vilkar/ and /angrerett/. Change them
 * together: docs/content/juridiske-sider.md.
 */

declare(strict_types=1);

const DP_SELGER = [
    'navn' => 'Designporten Hovde',
    'orgnr' => '835 792 552',
    'adresse' => 'Nyveien 1457',
    'poststed' => '1960 Løken',
    'epost' => 'kontakt@designporten.no',
    'nettsted' => 'https://designporten.no',
];

/** One headed part of a plain-text e-mail. */
function dp_kjop_del(string $tittel, string ...$avsnitt): string
{
    return $tittel . "\n" . str_repeat('-', mb_strlen($tittel)) . "\n" . implode("\n\n", $avsnitt);
}

/** «26. desember 2026», Norwegian time. */
function dp_kjop_dato(?int $tid = null): string
{
    $d = (new DateTimeImmutable('@' . ($tid ?? time())))->setTimezone(new DateTimeZone('Europe/Oslo'));
    $mnd = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
    return $d->format('j') . '. ' . $mnd[(int) $d->format('n') - 1] . ' ' . $d->format('Y');
}

/** The standard withdrawal form, with what we know filled in. */
function dp_kjop_angreskjema(string $gjelder): string
{
    $s = DP_SELGER;
    return dp_kjop_del(
        'Angreskjema',
        'Fyll ut og send dette bare hvis du vil angre kjøpet.',
        "Til: {$s['navn']}, {$s['adresse']}, {$s['poststed']}, {$s['epost']}",
        "Jeg/vi underretter herved om at jeg/vi ønsker å gå fra min/vår avtale om kjøp av følgende varer eller tjenester:\n$gjelder",
        "Bestilt den / mottatt den:\nForbrukerens navn:\nForbrukerens adresse:\nDato:\nUnderskrift (bare når skjemaet sendes på papir):",
    );
}

/**
 * The whole block under a confirmation. $angrerett is the paragraphs about
 * withdrawal; $skjemaGjelder is what the form is about, or null when nothing
 * in the purchase can be withdrawn from; $reklamasjon is for goods.
 */
function dp_kjop_vilkar(array $angrerett, ?string $skjemaGjelder, bool $reklamasjon): string
{
    $s = DP_SELGER;
    $deler = [
        'Ta vare på denne e-posten. Her står det hvem du har handlet med, og hva du har rett til.',
        dp_kjop_del('Selger', "{$s['navn']}, org.nr. {$s['orgnr']}\n{$s['adresse']}, {$s['poststed']}\n{$s['epost']}"),
        dp_kjop_del('Angrerett', ...$angrerett),
    ];
    if ($reklamasjon) {
        $deler[] = dp_kjop_del(
            'Hvis noe er feil med varen',
            'Skriv til oss innen rimelig tid etter at du oppdaget feilen. To måneder er alltid tidsnok. Du kan klage i to år '
                . 'etter at du fikk varen, og i fem år hvis den er ment å vare vesentlig lenger enn to år.',
        );
    }
    $deler[] = dp_kjop_del(
        'Vilkår og klage',
        "Alle vilkårene: {$s['nettsted']}/vilkar/",
        'Blir vi ikke enige om noe, kan du få hjelp av Forbrukertilsynet: https://www.forbrukertilsynet.no/, telefon 23 40 06 00.',
    );
    if ($skjemaGjelder !== null) $deler[] = dp_kjop_angreskjema($skjemaGjelder);
    return implode("\n\n\n", $deler);
}
