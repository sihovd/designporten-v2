/**
 * Lokal fjærrespons ved berøring (fra MorphForge runde 3). Der pekeren eller en finger stryker
 * over et bånd, slipper båndet taket, får et dytt i bevegelsesretningen og disser til ro.
 * Dette er lokal respons: den inngår ikke i hovedtilstanden eller hash-en, og flytter aldri HTML.
 */
import { Tilstand } from './motor';
import { ANTALL, N } from './typer';

const RADIUS = 120;

export class Beroring {
  private av = new Float32Array(ANTALL * N * 2);
  private fart = new Float32Array(ANTALL * N * 2);
  private px = 0;
  private py = 0;
  private vx = 0;
  private vy = 0;
  private sist = -1e9;
  energi = 0;

  /** Pekerposisjon i visningskoordinater. */
  flytt(x: number, y: number, naa: number): void {
    const dt = Math.min(0.1, Math.max(0.004, (naa - this.sist) / 1000));
    if (naa - this.sist < 200) {
      this.vx = (x - this.px) / dt;
      this.vy = (y - this.py) / dt;
    } else {
      this.vx = 0;
      this.vy = 0;
    }
    this.px = x;
    this.py = y;
    this.sist = naa;
    this.energi = Math.max(this.energi, 1);
  }

  /** Ett steg. Legger avviket på senterlinjene i t. scrollY gjør pekeren om til dokumentkoordinater. */
  steg(t: Tilstand, dt: number, naa: number, scrollY: number): void {
    const aktiv = naa - this.sist < 140;
    const fx = Math.max(-1600, Math.min(1600, this.vx));
    const fy = Math.max(-1600, Math.min(1600, this.vy));
    const px = this.px;
    const py = this.py + scrollY;
    let energi = 0;
    const h = Math.min(0.033, dt);
    for (let b = 0; b < ANTALL; b++) {
      const f = t.baand[b];
      const grad = 0.15 + 0.85 * f.lev;
      const o = b * N * 2;
      for (let j = 0; j < N; j++) {
        const q = o + j * 2;
        let ax = -90 * this.av[q] - 7.5 * this.fart[q];
        let ay = -90 * this.av[q + 1] - 7.5 * this.fart[q + 1];
        if (aktiv) {
          const dx = f.c[j * 2] - px;
          const dy = f.c[j * 2 + 1] - py;
          const d2 = dx * dx + dy * dy;
          if (d2 < RADIUS * RADIUS) {
            const w = 1 - Math.sqrt(d2) / RADIUS;
            const k = w * w * grad * f.a[j];
            ax += (fx * 7 + 0) * k;
            ay += (fy * 7 + 700) * k;
          }
        }
        this.fart[q] += ax * h;
        this.fart[q + 1] += ay * h;
      }
      // naboene drar i hverandre, så båndet henger som et tau og ikke som løse punkter
      for (let j = 1; j < N - 1; j++) {
        const q = o + j * 2;
        this.fart[q] += (this.fart[q - 2] + this.fart[q + 2] - 2 * this.fart[q]) * 0.2;
        this.fart[q + 1] += (this.fart[q - 1] + this.fart[q + 3] - 2 * this.fart[q + 1]) * 0.2;
      }
      for (let j = 0; j < N; j++) {
        const q = o + j * 2;
        let x = this.av[q] + this.fart[q] * h;
        let y = this.av[q + 1] + this.fart[q + 1] * h;
        const l = Math.hypot(x, y);
        if (l > 70) {
          x *= 70 / l;
          y *= 70 / l;
        }
        this.av[q] = x;
        this.av[q + 1] = y;
        f.c[j * 2] += x;
        f.c[j * 2 + 1] += y;
        energi += Math.abs(x) + Math.abs(y) + (Math.abs(this.fart[q]) + Math.abs(this.fart[q + 1])) * 0.02;
      }
    }
    this.energi = aktiv ? Math.max(energi, 1) : energi;
  }

  nullstill(): void {
    this.av.fill(0);
    this.fart.fill(0);
    this.energi = 0;
  }
}
