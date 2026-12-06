/**
 * Tidslinjen: gjør stasjonenes målte plass i dokumentet om til posisjon på reisen.
 * Scroll er posisjon langs en bane: siktelinjen (midt i visningen) ligger alltid mellom to
 * stasjoner, og t sier hvor langt forvandlingen mellom dem er kommet. Nær en stasjon står
 * formen i ro (hold), så innholdet der kan leses. Ingen scrollgrenser er hardkodet.
 */
import { klem01 } from '../motor/easing';

export interface Punkt { i: number; t: number; u: number }

export class Tidslinje {
  sentre: number[] = [];
  private hold = 0;

  sett(sentre: number[], vh: number): void {
    this.sentre = sentre;
    this.hold = vh * 0.2;
  }

  finn(sikte: number, ut: Punkt): Punkt {
    const y = this.sentre;
    const n = y.length;
    if (n === 0 || sikte <= y[0]) {
      ut.i = 0; ut.t = 0; ut.u = 0;
      return ut;
    }
    if (sikte >= y[n - 1]) {
      ut.i = Math.max(0, n - 2); ut.t = 1; ut.u = 1;
      return ut;
    }
    let i = 0;
    while (i < n - 2 && sikte >= y[i + 1]) i++;
    const avstand = y[i + 1] - y[i];
    const hold = Math.min(this.hold, avstand * 0.3);
    ut.i = i;
    ut.u = (sikte - y[i]) / avstand;
    ut.t = klem01((sikte - y[i] - hold) / (avstand - 2 * hold));
    return ut;
  }

  /** Global framdrift 0..1 gjennom hele reisen. */
  global(p: Punkt): number {
    const n = this.sentre.length;
    return n < 2 ? 0 : (p.i + p.u) / (n - 1);
  }
}
