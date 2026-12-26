/**
 * A random key for one form. The server stores the same key with the same
 * content only once (php/api/cms/_crm.php), so a double click or a new try
 * after a lost answer never becomes a second enquiry.
 */
export function nyNokkel(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
}
