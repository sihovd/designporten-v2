/**
 * A picture of the bit of the Print page that is torn off in the rift. The
 * browser gives no access to its own picture of the page, so the bit is drawn
 * again from what lies there: backgrounds, pictures and words. Good enough for
 * a scrap on a thread, and only a few milliseconds of work on the way out.
 */
import { flikplass } from './flik';

const NOKKEL = 'dp-rift-flik';
const TETT = 2;

export function tegnUtsnitt(dokument: Document, bredde: number, hoyde: number): HTMLCanvasElement | null {
  const p = flikplass({ bredde, hoyde });
  const ramme = new DOMRect(
    bredde / 2 + p.x - p.bredde / 2,
    hoyde / 2 + p.y - p.hoyde / 2,
    p.bredde,
    p.hoyde,
  );
  const treffer = (r: DOMRect) =>
    r.width > 0 &&
    r.right > ramme.left &&
    r.left < ramme.right &&
    r.bottom > ramme.top &&
    r.top < ramme.bottom;
  const lerret = dokument.createElement('canvas');
  lerret.width = Math.round(p.bredde * TETT);
  lerret.height = Math.round(p.hoyde * TETT);
  const c = lerret.getContext('2d');
  if (!c) return null;
  c.fillStyle = getComputedStyle(dokument.body).backgroundColor;
  c.fillRect(0, 0, lerret.width, lerret.height);
  c.scale(TETT, TETT);
  c.translate(-ramme.left, -ramme.top);
  c.textBaseline = 'alphabetic';

  const gaa = (el: Element) => {
    const stil = getComputedStyle(el);
    if (stil.display === 'none' || stil.visibility === 'hidden' || +stil.opacity < 0.1) return;
    const r = el.getBoundingClientRect();
    if (treffer(r)) {
      if (!/^(transparent|rgba\(.*, 0\))$/.test(stil.backgroundColor)) {
        c.fillStyle = stil.backgroundColor;
        c.beginPath();
        c.roundRect(
          r.left,
          r.top,
          r.width,
          r.height,
          Math.min(parseFloat(stil.borderRadius) || 0, r.height / 2),
        );
        c.fill();
      }
      if (el instanceof HTMLImageElement && el.complete && el.naturalWidth) {
        // as object-fit: cover with object-position
        const s = Math.max(r.width / el.naturalWidth, r.height / el.naturalHeight);
        const [px = 50, py = 50] = stil.objectPosition.split(' ').map(parseFloat);
        const [b, h] = [r.width / s, r.height / s];
        const [x, y] = [((el.naturalWidth - b) * px) / 100, ((el.naturalHeight - h) * py) / 100];
        c.drawImage(el, x, y, b, h, r.left, r.top, r.width, r.height);
      }
    }
    for (const barn of el.childNodes) {
      if (barn instanceof Element) gaa(barn);
      else if (barn instanceof Text && treffer(r)) {
        c.fillStyle = stil.color;
        c.font = `${stil.fontWeight} ${stil.fontSize} ${stil.fontFamily}`;
        c.letterSpacing = stil.letterSpacing === 'normal' ? '0px' : stil.letterSpacing;
        for (const ord of barn.data.matchAll(/\S+/g)) {
          const omraade = dokument.createRange();
          omraade.setStart(barn, ord.index);
          omraade.setEnd(barn, ord.index + ord[0].length);
          const o = omraade.getBoundingClientRect();
          if (!treffer(o)) continue;
          const m = c.measureText(ord[0]);
          const luft = (o.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
          const tekst = stil.textTransform === 'uppercase' ? ord[0].toUpperCase() : ord[0];
          c.fillText(tekst, o.left, o.top + luft + m.fontBoundingBoxAscent);
        }
      }
    }
  };
  gaa(dokument.body);
  return lerret;
}

/** Just before Print is left: keeps the bit for the next page. */
export function lagreUtsnitt(): void {
  try {
    const bilde = tegnUtsnitt(document, innerWidth, innerHeight)?.toDataURL('image/jpeg', 0.85);
    if (bilde) sessionStorage.setItem(NOKKEL, bilde);
  } catch {
    // full or blocked storage, or a picture from another site: the rift is shown without the scrap
  }
}

export async function hentUtsnitt(): Promise<HTMLImageElement | null> {
  try {
    const adresse = sessionStorage.getItem(NOKKEL);
    if (!adresse) return null;
    sessionStorage.removeItem(NOKKEL);
    const bilde = new Image();
    bilde.src = adresse;
    await bilde.decode();
    return bilde;
  } catch {
    return null;
  }
}
