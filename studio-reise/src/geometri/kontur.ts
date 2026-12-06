/**
 * Kontur = en polylinje med n punkter (x,y flatet ut) og en «hjørnevekt» per punkt.
 * En kontur er «lukket» når første og siste punkt faller sammen. Motoren har bevisst
 * ingen egen lukket/åpen-topologi: åpen → lukket skjer ved at endepunktene føres sammen.
 */
export interface Contour {
  n: number;
  pts: Float32Array; // 2n
  corner: Float32Array; // n, 0 = glatt, 1 = hardt hjørne
}

export function makeContour(n: number): Contour {
  return { n, pts: new Float32Array(n * 2), corner: new Float32Array(n) };
}

export function cloneContour(c: Contour): Contour {
  return { n: c.n, pts: new Float32Array(c.pts), corner: new Float32Array(c.corner) };
}

/**
 * Bygger en bane av linjer, kubiske Bézier-kurver og sirkelbuer, flater den ut tett,
 * og sampler den etter buelengde. Landemerker (hjørner, ekstrempunkter) havner alltid
 * nøyaktig på et samplepunkt, slik at hjørner overlever morphing.
 */
export class PathBuilder {
  private pieces: number[][] = [];
  private marks: number[] = []; // hjørnevekt ved starten av hvert stykke etter det første
  private cur: number[] = [];
  private x = 0;
  private y = 0;

  moveTo(x: number, y: number): this {
    this.cur = [x, y];
    this.x = x;
    this.y = y;
    return this;
  }

  lineTo(x: number, y: number): this {
    this.cur.push(x, y);
    this.x = x;
    this.y = y;
    return this;
  }

  cubicTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number, steps = 32): this {
    const x0 = this.x;
    const y0 = this.y;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      const a = u * u * u;
      const b = 3 * u * u * t;
      const c = 3 * u * t * t;
      const d = t * t * t;
      this.cur.push(a * x0 + b * c1x + c * c2x + d * x, a * y0 + b * c1y + c * c2y + d * y);
    }
    this.x = x;
    this.y = y;
    return this;
  }

  /** Sirkelbue rundt (cx,cy) fra vinkel a0 til a1 (radianer, y peker ned). */
  arc(cx: number, cy: number, r: number, a0: number, a1: number, steps = 64): this {
    for (let i = 1; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      this.cur.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    this.x = cx + Math.cos(a1) * r;
    this.y = cy + Math.sin(a1) * r;
    return this;
  }

  /** Marker nåværende punkt som landemerke. weight 1 = hardt hjørne, 0 = glatt ekstrempunkt. */
  mark(weight = 1): this {
    this.pieces.push(this.cur);
    this.marks.push(weight);
    this.cur = [this.x, this.y];
    return this;
  }

  sample(n: number): Contour {
    const pieces = [...this.pieces, this.cur].filter((p) => p.length >= 4);
    const marks = this.marks.slice(0, pieces.length - 1);
    const lens = pieces.map(polyLength);
    const total = lens.reduce((a, b) => a + b, 0) || 1;
    const intervals = n - 1;
    // Fordel intervaller proporsjonalt med buelengde, minst ett per stykke.
    const alloc = lens.map((l) => Math.max(1, Math.round((l / total) * intervals)));
    let diff = intervals - alloc.reduce((a, b) => a + b, 0);
    while (diff !== 0) {
      // Juster stykket der feilen per intervall blir minst.
      let best = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < alloc.length; i++) {
        if (diff < 0 && alloc[i] <= 1) continue;
        const score = diff > 0 ? lens[i] / alloc[i] : -lens[i] / (alloc[i] - 1);
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
      alloc[best] += diff > 0 ? 1 : -1;
      diff += diff > 0 ? -1 : 1;
    }
    const out = makeContour(n);
    let k = 0;
    for (let i = 0; i < pieces.length; i++) {
      const m = alloc[i];
      resamplePiece(pieces[i], lens[i], m, out.pts, k);
      if (i > 0) out.corner[k] = marks[i - 1];
      k += m;
    }
    const last = pieces[pieces.length - 1];
    out.pts[k * 2] = last[last.length - 2];
    out.pts[k * 2 + 1] = last[last.length - 1];
    return out;
  }
}

function polyLength(p: number[]): number {
  let l = 0;
  for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return l;
}

/** Skriver m punkter (start inkludert, slutt ekskludert) jevnt fordelt etter buelengde. */
function resamplePiece(p: number[], len: number, m: number, out: Float32Array, offset: number): void {
  let seg = 0;
  let acc = 0;
  let segLen = Math.hypot(p[2] - p[0], p[3] - p[1]);
  const last = p.length / 2 - 2;
  for (let j = 0; j < m; j++) {
    const target = (len * j) / m;
    while (acc + segLen < target && seg < last) {
      acc += segLen;
      seg++;
      segLen = Math.hypot(p[seg * 2 + 2] - p[seg * 2], p[seg * 2 + 3] - p[seg * 2 + 1]);
    }
    const t = segLen > 1e-9 ? (target - acc) / segLen : 0;
    out[(offset + j) * 2] = p[seg * 2] + (p[seg * 2 + 2] - p[seg * 2]) * t;
    out[(offset + j) * 2 + 1] = p[seg * 2 + 1] + (p[seg * 2 + 3] - p[seg * 2 + 1]) * t;
  }
}

/** Lukket polygon med harde hjørner. Sømmen legges midt på siste kant. */
export function polygonContour(verts: number[][], n: number): Contour {
  const b = new PathBuilder();
  const l = verts[verts.length - 1];
  const f = verts[0];
  const mx = (l[0] + f[0]) / 2;
  const my = (l[1] + f[1]) / 2;
  b.moveTo(mx, my);
  for (const v of verts) b.lineTo(v[0], v[1]).mark(1);
  b.lineTo(mx, my);
  return b.sample(n);
}
