// Muzyka w wiosce: gra, gdy postać jest w obrębie murów miasta (albo w budynku), po wyjściu cichnie przez 5 s
// i zatrzymuje się (przy powrocie gra dalej od tego miejsca). Po końcu utworu 15 s przerwy i od początku.
// Głośność osobna (ustawienia gry, localStorage „glastemia.music”), wyciszenie (M) wspólne z efektami.
import { assetUrl } from '../assets';
import { sfx } from './sfx';

const FADE_OUT = 5;          // s wyciszania po wyjściu z wioski
const FADE_IN = 2;           // s narastania po wejściu
const GAP = 15;              // s przerwy po końcu utworu
const LEVEL = 0.55;          // muzyka ciszej niż efekty
const KEY = 'glastemia.music';

class Music {
  private el: HTMLAudioElement | null = null;
  private fade = 0;          // 0–1
  private gapLeft = 0;       // > 0 – przerwa po końcu utworu
  private restart = false;   // po przerwie zacznij od początku
  private inTown = false;
  private retry = 0;
  private vol = 0.6;

  constructor() {
    try {
      const v = localStorage.getItem(KEY);
      if (v != null && !Number.isNaN(Number(v))) this.vol = Math.min(1, Math.max(0, Number(v)));
    } catch { /* bez pamięci – domyślna głośność */ }
  }

  /** głośność muzyki 0–1 (osobno od efektów; M wycisza oba) */
  get volume() { return this.vol; }
  setVolume(v: number) {
    this.vol = Math.min(1, Math.max(0, v));
    try { localStorage.setItem(KEY, String(this.vol)); } catch { /* bez zapisu */ }
  }

  private ensure(): HTMLAudioElement | null {
    if (this.el) return this.el;
    if (typeof Audio === 'undefined') return null;
    const a = new Audio();
    const ogg = a.canPlayType('audio/ogg; codecs="vorbis"');
    a.src = assetUrl(ogg ? 'audio/village.ogg' : 'audio/village.m4a');
    a.preload = 'auto';
    a.loop = false;
    a.volume = 0;
    a.addEventListener('ended', () => { this.gapLeft = GAP; this.restart = true; });
    this.el = a;
    return a;
  }

  /** czy postać jest w wiosce (wywoływane co klatkę) */
  setInTown(on: boolean) { this.inTown = on; }

  /** stan do testów */
  get state() {
    const a = this.el;
    return { playing: !!a && !a.paused, volume: a ? a.volume : 0, fade: this.fade, gap: this.gapLeft, inTown: this.inTown };
  }

  update(dt: number) {
    if (!this.inTown && !this.el) return;
    const a = this.ensure();
    if (!a) return;
    if (this.gapLeft > 0) { this.gapLeft = Math.max(0, this.gapLeft - dt); return; }
    if (this.inTown) {
      if (a.paused) {
        this.retry -= dt;
        if (this.retry <= 0) {
          this.retry = 1;                                  // przeglądarka może blokować dźwięk do pierwszego kliknięcia
          if (this.restart) { a.currentTime = 0; this.restart = false; }
          a.play().catch(() => { /* spróbujemy za chwilę */ });
        }
      }
      this.fade = Math.min(1, this.fade + dt / FADE_IN);
    } else {
      this.fade = Math.max(0, this.fade - dt / FADE_OUT);
      if (this.fade <= 0 && !a.paused) a.pause();
    }
    a.volume = Math.max(0, Math.min(1, (sfx.isMuted ? 0 : this.vol) * LEVEL * this.fade));
  }
}

export const music = new Music();
