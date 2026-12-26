<?php
/**
 * The account module's contract for the other parts on this server
 * (Sign Forge's own API comes in stage C). They include this file and use
 * only these functions, never the account tables. See
 * docs/architecture/tjenesteplattform.md.
 */

declare(strict_types=1);

require_once __DIR__ . '/_konto.php';

/** Bumped when a function below changes in a way callers notice. */
const KONTO_GRENSESNITT_VERSJON = 3;

function konto_versjon(): int
{
    return KONTO_GRENSESNITT_VERSJON;
}

/** The signed-in member as other parts may see them, or null (also when accounts are switched off). */
function konto_innlogget(): ?array
{
    if (konto_konfig() === null) return null;
    $m = konto_medlem();
    return $m === null ? null : ['id' => (int) $m['id'], 'navn' => $m['navn'], 'status' => 'aktiv'];
}

/**
 * Whether member `$id` may use a service (an id in tjenester.json). The
 * server decides; a list in the browser is only for showing.
 */
function konto_har_tilgang(int $id, string $tjeneste): bool
{
    if (konto_konfig() === null) return false;
    $m = konto_en("SELECT * FROM dp_medlemmer WHERE id = ? AND status = 'aktiv'", [$id]);
    return $m !== null && konto_tilgang($m, $tjeneste);
}

/** Whether member `$id` may use a feature of a service ('sign-forge', 'publisering'). Since version 2. */
function konto_har_funksjon(int $id, string $tjeneste, string $funksjon): bool
{
    if (konto_konfig() === null) return false;
    $m = konto_en("SELECT * FROM dp_medlemmer WHERE id = ? AND status = 'aktiv'", [$id]);
    return $m !== null && (konto_tilganger($m)[$tjeneste]['funksjoner'][$funksjon]['tilgang'] ?? false);
}

/**
 * The member with this e-mail address as the CMS's customer register may show
 * them, or null (also when accounts are switched off). Since version 3.
 * The CMS decides who may ask: only its administrators see customers.
 *
 * @return ?array{id: int, navn: string, pakke: string, betaling: string, bekreftet: bool, status: string}
 */
function konto_medlem_etter_epost(string $epost): ?array
{
    if (konto_konfig() === null) return null;
    $epost = mb_strtolower(trim($epost));
    foreach (konto_alle('SELECT * FROM dp_medlemmer WHERE epost = ?', [$epost]) as $m) {
        // The database may treat «å» and «a» as the same letter; an address is one mailbox.
        if ($m['epost'] !== $epost) continue;
        return [
            'id' => (int) $m['id'], 'navn' => $m['navn'], 'pakke' => konto_plan($m)['navn'],
            'betaling' => $m['betaling_status'], 'bekreftet' => $m['epost_bekreftet'] !== null, 'status' => $m['status'],
        ];
    }
    return null;
}
