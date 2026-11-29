/**
 * Editor state that is not saved and not undone: the selected module, the module being placed
 * (chosen in the tray or dragged from it) and whether the wiggle is playing. One state per workbench.
 */
import { signal, type Signal } from '@preact/signals';
import type { Arbeidsbenk } from '../../core/arbeidsbenk';

export interface Plassering {
  /** Catalogue id of the module being placed. */
  type: string;
  /** While dragging: the pointer (client px). */
  dra?: { x: number; y: number };
}

export interface CfTilstand {
  valgt: Signal<string | null>;
  plasser: Signal<Plassering | null>;
  vrikk: Signal<boolean>;
}

const tilstander = new WeakMap<Arbeidsbenk, CfTilstand>();

export function tilstand(benk: Arbeidsbenk): CfTilstand {
  let t = tilstander.get(benk);
  if (!t) {
    t = {
      valgt: signal<string | null>(null),
      plasser: signal<Plassering | null>(null),
      vrikk: signal(false),
    };
    tilstander.set(benk, t);
  }
  return t;
}
