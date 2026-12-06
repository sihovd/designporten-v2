/**
 * Strek → flate via eksplisitt båndkontur. Senterlinjen forskyves langs normalen med en
 * fortegnsbestemt halvbredde; når fortegnet skifter, krysser kantene hverandre og båndet
 * vrenges. Kantene rekonstrueres som kubiske Bézier-kurver (Catmull–Rom) der tangentene
 * dempes av hjørnevekten, slik at harde hjørner bevares.
 */
const MAX = 512;
const lx = new Float32Array(MAX);
const ly = new Float32Array(MAX);
const rx = new Float32Array(MAX);
const ry = new Float32Array(MAX);
const nx = new Float32Array(MAX);
const ny = new Float32Array(MAX);
const mit = new Float32Array(MAX);

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** Enhetsnormaler og gjæringsfaktor per punkt. */
export function computeNormals(pts: Float32Array, n: number, outNx: Float32Array = nx, outNy: Float32Array = ny, outMiter: Float32Array = mit): void {
  let ptx = 1;
  let pty = 0;
  for (let i = 0; i < n; i++) {
    const i0 = i > 0 ? i - 1 : i;
    const i1 = i < n - 1 ? i + 1 : i;
    let ax = pts[i * 2] - pts[i0 * 2];
    let ay = pts[i * 2 + 1] - pts[i0 * 2 + 1];
    let bx = pts[i1 * 2] - pts[i * 2];
    let by = pts[i1 * 2 + 1] - pts[i * 2 + 1];
    let al = Math.hypot(ax, ay);
    let bl = Math.hypot(bx, by);
    if (al < 1e-5 && bl < 1e-5) {
      ax = bx = ptx;
      ay = by = pty;
      al = bl = 1;
    } else if (al < 1e-5) {
      ax = bx; ay = by; al = bl;
    } else if (bl < 1e-5) {
      bx = ax; by = ay; bl = al;
    }
    ax /= al; ay /= al; bx /= bl; by /= bl;
    let tx = ax + bx;
    let ty = ay + by;
    const tl = Math.hypot(tx, ty);
    if (tl < 1e-4) {
      tx = bx; ty = by;
    } else {
      tx /= tl; ty /= tl;
    }
    ptx = tx; pty = ty;
    outNx[i] = -ty;
    outNy[i] = tx;
    const d = tx * bx + ty * by;
    outMiter[i] = 1 / Math.max(0.45, d);
  }
}

function edge(x: Float32Array, y: Float32Array, corner: Float32Array, n: number, from: number, to: number): string {
  // Catmull–Rom → kubisk Bézier, i retning from → to.
  const step = to > from ? 1 : -1;
  let s = '';
  for (let i = from; i !== to; i += step) {
    const j = i + step;
    const ip = i - step < 0 || i - step >= n ? i : i - step;
    const jn = j + step < 0 || j + step >= n ? j : j + step;
    const ki = (1 - corner[i]) / 6;
    const kj = (1 - corner[j]) / 6;
    const c1x = x[i] + (x[j] - x[ip]) * ki;
    const c1y = y[i] + (y[j] - y[ip]) * ki;
    const c2x = x[j] - (x[jn] - x[i]) * kj;
    const c2y = y[j] - (y[jn] - y[i]) * kj;
    s += `C${r1(c1x)} ${r1(c1y)} ${r1(c2x)} ${r1(c2y)} ${r1(x[j])} ${r1(y[j])}`;
  }
  return s;
}

/** Lukket båndkontur med runde ender. half = fortegnsbestemt halvbredde per punkt. */
export function ribbonPath(pts: Float32Array, corner: Float32Array, half: Float32Array, n: number): string {
  computeNormals(pts, n);
  for (let i = 0; i < n; i++) {
    const h = half[i] * (1 + (mit[i] - 1) * corner[i]);
    lx[i] = pts[i * 2] + nx[i] * h;
    ly[i] = pts[i * 2 + 1] + ny[i] * h;
    rx[i] = pts[i * 2] - nx[i] * h;
    ry[i] = pts[i * 2 + 1] - ny[i] * h;
  }
  const he = Math.abs(half[n - 1]);
  const hs = Math.abs(half[0]);
  const se = half[n - 1] >= 0 ? 0 : 1;
  const ss = half[0] >= 0 ? 0 : 1;
  let d = `M${r1(lx[0])} ${r1(ly[0])}`;
  d += edge(lx, ly, corner, n, 0, n - 1);
  d += `A${r1(he)} ${r1(he)} 0 0 ${se} ${r1(rx[n - 1])} ${r1(ry[n - 1])}`;
  d += edge(rx, ry, corner, n, n - 1, 0);
  d += `A${r1(hs)} ${r1(hs)} 0 0 ${ss} ${r1(lx[0])} ${r1(ly[0])}Z`;
  return d;
}

const cx = new Float32Array(MAX);
const cy = new Float32Array(MAX);

/** Senterlinjen som glatt bane. close = lukk med Z (for flatefyll). */
export function centerPath(pts: Float32Array, corner: Float32Array, n: number, close: boolean): string {
  for (let i = 0; i < n; i++) {
    cx[i] = pts[i * 2];
    cy[i] = pts[i * 2 + 1];
  }
  return `M${r1(cx[0])} ${r1(cy[0])}` + edge(cx, cy, corner, n, 0, n - 1) + (close ? 'Z' : '');
}

export interface RibbonSides { front: string; back: string }

/**
 * Tosidig bånd. Der halvbredden skifter fortegn har båndet snudd seg; forside og bakside
 * skilles i egne baner slik at baksiden kan skygges. Uten fortegnsskifte: én bane.
 */
export function ribbonSides(pts: Float32Array, corner: Float32Array, half: Float32Array, n: number): RibbonSides {
  let flips = false;
  for (let i = 1; i < n; i++) if (half[i] * half[0] < 0) { flips = true; break; }
  if (!flips) {
    const d = ribbonPath(pts, corner, half, n);
    return half[0] >= 0 ? { front: d, back: '' } : { front: '', back: d };
  }
  computeNormals(pts, n);
  for (let i = 0; i < n; i++) {
    const h = half[i];
    lx[i] = pts[i * 2] + nx[i] * h;
    ly[i] = pts[i * 2 + 1] + ny[i] * h;
    rx[i] = pts[i * 2] - nx[i] * h;
    ry[i] = pts[i * 2 + 1] - ny[i] * h;
  }
  let front = '';
  let back = '';
  let a = 0;
  while (a < n) {
    const pos = half[a] >= 0;
    let b = a;
    while (b + 1 < n && half[b + 1] >= 0 === pos) b++;
    let d: string;
    if (a === 0) {
      d = `M${r1(lx[0])} ${r1(ly[0])}`;
    } else {
      // Vendepunktet mellom a-1 og a: bredden er null der.
      const t = half[a - 1] / (half[a - 1] - half[a]);
      const x = pts[(a - 1) * 2] + (pts[a * 2] - pts[(a - 1) * 2]) * t;
      const y = pts[(a - 1) * 2 + 1] + (pts[a * 2 + 1] - pts[(a - 1) * 2 + 1]) * t;
      d = `M${r1(x)} ${r1(y)}L${r1(lx[a])} ${r1(ly[a])}`;
    }
    if (b > a) d += edge(lx, ly, corner, n, a, b);
    if (b === n - 1) {
      const he = Math.abs(half[b]);
      d += `A${r1(he)} ${r1(he)} 0 0 ${half[b] >= 0 ? 0 : 1} ${r1(rx[b])} ${r1(ry[b])}`;
    } else {
      const t = half[b] / (half[b] - half[b + 1]);
      const x = pts[b * 2] + (pts[(b + 1) * 2] - pts[b * 2]) * t;
      const y = pts[b * 2 + 1] + (pts[(b + 1) * 2 + 1] - pts[b * 2 + 1]) * t;
      d += `L${r1(x)} ${r1(y)}L${r1(rx[b])} ${r1(ry[b])}`;
    }
    if (b > a) d += edge(rx, ry, corner, n, b, a);
    if (a === 0) {
      const hs = Math.abs(half[0]);
      d += `A${r1(hs)} ${r1(hs)} 0 0 ${half[0] >= 0 ? 0 : 1} ${r1(lx[0])} ${r1(ly[0])}`;
    }
    d += 'Z';
    if (pos) front += d;
    else back += d;
    a = b + 1;
  }
  return { front, back };
}
