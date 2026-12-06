/**
 * Banebygger med buelengde-sampling og landemerker. Bygger på MorphForge (geometry/contour.ts):
 * hjørner havner alltid nøyaktig på et samplepunkt, så de overlever forvandlingene.
 */
export class Bane {
  private stykker: number[][] = [];
  private naa: number[] = [];
  private x = 0;
  private y = 0;

  fra(x: number, y: number): this {
    this.naa = [x, y];
    this.x = x;
    this.y = y;
    return this;
  }

  til(x: number, y: number): this {
    this.naa.push(x, y);
    this.x = x;
    this.y = y;
    return this;
  }

  kubisk(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number, steg = 28): this {
    const x0 = this.x;
    const y0 = this.y;
    for (let i = 1; i <= steg; i++) {
      const t = i / steg;
      const u = 1 - t;
      const a = u * u * u;
      const b = 3 * u * u * t;
      const c = 3 * u * t * t;
      const d = t * t * t;
      this.naa.push(a * x0 + b * c1x + c * c2x + d * x, a * y0 + b * c1y + c * c2y + d * y);
    }
    this.x = x;
    this.y = y;
    return this;
  }

  /** Sirkelbue rundt (cx,cy) fra vinkel a0 til a1 (radianer, y peker ned). */
  bue(cx: number, cy: number, r: number, a0: number, a1: number, steg = 48): this {
    for (let i = 1; i <= steg; i++) {
      const a = a0 + ((a1 - a0) * i) / steg;
      this.naa.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    this.x = cx + Math.cos(a1) * r;
    this.y = cy + Math.sin(a1) * r;
    return this;
  }

  /** Marker nåværende punkt som hjørne: det får sitt eget samplepunkt. */
  hjorne(): this {
    this.stykker.push(this.naa);
    this.naa = [this.x, this.y];
    return this;
  }

  /** n punkter jevnt fordelt etter buelengde, med hjørnene nøyaktig på et punkt. */
  punkter(n: number): Float32Array {
    const stykker = [...this.stykker, this.naa].filter((p) => p.length >= 4);
    const lengder = stykker.map(lengde);
    const total = lengder.reduce((a, b) => a + b, 0) || 1;
    const intervaller = n - 1;
    const antall = lengder.map((l) => Math.max(1, Math.round((l / total) * intervaller)));
    let diff = intervaller - antall.reduce((a, b) => a + b, 0);
    while (diff !== 0) {
      let best = 0;
      let bestPoeng = -Infinity;
      for (let i = 0; i < antall.length; i++) {
        if (diff < 0 && antall[i] <= 1) continue;
        const poeng = diff > 0 ? lengder[i] / antall[i] : -lengder[i] / (antall[i] - 1);
        if (poeng > bestPoeng) {
          bestPoeng = poeng;
          best = i;
        }
      }
      antall[best] += diff > 0 ? 1 : -1;
      diff += diff > 0 ? -1 : 1;
    }
    const ut = new Float32Array(n * 2);
    let k = 0;
    for (let i = 0; i < stykker.length; i++) {
      sampleStykke(stykker[i], lengder[i], antall[i], ut, k);
      k += antall[i];
    }
    const siste = stykker[stykker.length - 1];
    ut[k * 2] = siste[siste.length - 2];
    ut[k * 2 + 1] = siste[siste.length - 1];
    return ut;
  }
}

function lengde(p: number[]): number {
  let l = 0;
  for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return l;
}

function sampleStykke(p: number[], len: number, m: number, ut: Float32Array, forskyv: number): void {
  let seg = 0;
  let akk = 0;
  let segLen = Math.hypot(p[2] - p[0], p[3] - p[1]);
  const siste = p.length / 2 - 2;
  for (let j = 0; j < m; j++) {
    const maal = (len * j) / m;
    while (akk + segLen < maal && seg < siste) {
      akk += segLen;
      seg++;
      segLen = Math.hypot(p[seg * 2 + 2] - p[seg * 2], p[seg * 2 + 3] - p[seg * 2 + 1]);
    }
    const t = segLen > 1e-9 ? (maal - akk) / segLen : 0;
    ut[(forskyv + j) * 2] = p[seg * 2] + (p[seg * 2 + 2] - p[seg * 2]) * t;
    ut[(forskyv + j) * 2 + 1] = p[seg * 2 + 1] + (p[seg * 2 + 3] - p[seg * 2 + 1]) * t;
  }
}

/** Enhetsnormal og gjæring per punkt (venstre side i fartsretningen, y ned). */
export function normaler(pts: Float32Array, n: number, nx: Float32Array, ny: Float32Array, gjaering: Float32Array): void {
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
      ax = bx;
      ay = by;
      al = bl;
    } else if (bl < 1e-5) {
      bx = ax;
      by = ay;
      bl = al;
    }
    ax /= al;
    ay /= al;
    bx /= bl;
    by /= bl;
    let tx = ax + bx;
    let ty = ay + by;
    const tl = Math.hypot(tx, ty);
    if (tl < 1e-4) {
      tx = bx;
      ty = by;
    } else {
      tx /= tl;
      ty /= tl;
    }
    ptx = tx;
    pty = ty;
    nx[i] = -ty;
    ny[i] = tx;
    gjaering[i] = 1 / Math.max(0.5, tx * bx + ty * by);
  }
}
