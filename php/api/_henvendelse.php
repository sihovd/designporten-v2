<?php
/**
 * An enquiry on its way from a form on the site to Designporten. Shared by
 * the idea and contact forms (foresporsel/) and the cart (bestilling/).
 *
 * With the CMS on, the enquiry is stored in the CRM first (cms/_crm.php). The
 * visitor then gets the receipt whether or not the e-mail works; an e-mail
 * that failed is shown in the CRM, where it can be sent again. Without the
 * CMS, or when its database fails, the e-mail is the delivery, as before, and
 * a failure is told to the visitor. A message is never dropped silently.
 */

declare(strict_types=1);

require_once __DIR__ . '/_felles.php';

/** Why the enquiry was not delivered, in words for the visitor. */
final class HenvendelseFeil extends RuntimeException
{
    public function __construct(string $melding, public readonly int $status)
    {
        parent::__construct($melding);
    }
}

/**
 * Delivers one enquiry and returns its reference. $h is described at
 * cms_crm_motta(); `avsender.epost` is where Designporten's reply goes.
 */
function dp_henvendelse(array $h): string
{
    // A visitor who closes the page must not stop the delivery half way.
    ignore_user_abort(true);
    $ref = dp_henvendelse_i_crm($h);
    if ($ref !== null) return $ref;

    $oppsett = dp_oppsett();
    if ($oppsett === null) {
        error_log('Designporten skjema: api/oppsett.php mangler eller er ufullstendig.');
        throw new HenvendelseFeil('Skjemaet er ikke koblet til e-post ennå. Prøv igjen senere.', 503);
    }
    try {
        $ref = dp_send($oppsett, $h['emne'], $h['felter'], $h['avsender']['epost'], $h['vedlegg']);
    } catch (Throwable $e) {
        error_log('Designporten skjema: e-posten feilet: ' . $e->getMessage());
    }
    return $ref ?? throw new HenvendelseFeil('Meldingen kunne ikke sendes akkurat nå. Prøv igjen om litt.', 503);
}

/** Stores the enquiry in the CRM and e-mails the notice. Null: no CRM on this server, or it could not store it. */
function dp_henvendelse_i_crm(array $h): ?string
{
    $kjerne = __DIR__ . '/cms/_kjerne.php';
    if (!is_file($kjerne)) return null;
    try {
        require_once $kjerne;
        if (cms_konfig() === null) return null;
        ['rad' => $rad, 'gjentatt' => $gjentatt] = cms_crm_motta($h);
    } catch (Throwable $e) {
        if ($e instanceof CmsFeil && $e->status === 429) throw new HenvendelseFeil($e->getMessage(), 429);
        // A «duplicate entry» message quotes the value, so those only log the code.
        $grunn = str_starts_with((string) $e->getCode(), '23') ? '' : ': ' . $e->getMessage();
        error_log('Designporten skjema: ikke lagret i CRM-et, sendes bare på e-post (' . get_class($e) . ' ' . $e->getCode() . $grunn . ')');
        return null;
    }
    // The same submission again: the first one is stored and its e-mail is out (or on its way).
    if (!$gjentatt) cms_crm_meld_fra($rad, $h['vedlegg']);
    return $rad['referanse'];
}
