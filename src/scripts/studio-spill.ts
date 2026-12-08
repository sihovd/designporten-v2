/**
 * The ten-second example game under «Minispill som reklame» on the Studio page.
 * A real, small game: hit the portal as many times as you can. It works with
 * mouse, touch and keyboard, runs a timer only while a round is on, and moves
 * the target without animation when reduced motion is asked for (CSS).
 */
const SEKUNDER = 10;

export function startStudioSpill(): void {
  const rot = document.querySelector<HTMLElement>('[data-spill]');
  if (!rot) return;
  const mal = rot.querySelector<HTMLButtonElement>('[data-spill-mal]')!;
  const start = rot.querySelector<HTMLButtonElement>('[data-spill-start]')!;
  const teller = rot.querySelector<HTMLElement>('[data-spill-teller]')!;
  const status = rot.querySelector<HTMLElement>('[data-spill-status]')!;
  const { igjen = '', resultat = '' } = rot.dataset;

  let treff = 0;
  let tid = 0;
  let klokke = 0;

  function flytt(): void {
    // keep the whole target inside the field
    mal.style.left = `${8 + Math.random() * 84}%`;
    mal.style.top = `${14 + Math.random() * 72}%`;
  }

  const vis = () => (teller.textContent = `${tid} s · ${treff} treff`);

  function slutt(): void {
    clearInterval(klokke);
    klokke = 0;
    mal.disabled = true;
    rot!.classList.remove('spiller');
    status.textContent = `${treff} ${resultat}`;
    start.textContent = igjen;
    start.hidden = false;
    start.focus();
  }

  start.addEventListener('click', () => {
    treff = 0;
    tid = SEKUNDER;
    status.textContent = '';
    start.hidden = true;
    mal.disabled = false;
    rot.classList.add('spiller');
    flytt();
    vis();
    mal.focus({ preventScroll: true });
    klokke = window.setInterval(() => {
      tid -= 1;
      vis();
      if (tid <= 0) slutt();
    }, 1000);
  });

  mal.addEventListener('click', () => {
    if (!klokke) return;
    treff += 1;
    flytt();
    vis();
  });

  // Leaving the page mid-round ends it, so no timer is left running.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && klokke) slutt();
  });
}
