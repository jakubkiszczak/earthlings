// Muzyka stref: wioska (w murach miasta i w budynkach), poza miastem, cmentarzysko. Grający utwór należy do bieżącej strefy;
// po zmianie strefy poprzedni cichnie przez 5 s i zatrzymuje się (przy powrocie gra dalej od tego miejsca), nowy narasta
// przez 2 s. Po końcu utworu 15 s przerwy i od początku. Głośność osobna (ustawienia gry, localStorage „glastemia.music”),
// wyciszenie samej muzyki („glastemia.music.muted”) – w ustawieniach, niezależnie od efektów. Karczma: własny podkład (muzyka i gwar, paczka glastemia_karczma_cellcog_20s) w pętli bez przerwy.
import { assetUrl } from '../assets';

const FADE_OUT = 5;          // s wyciszania po wyjściu ze strefy
const FADE_IN = 2;           // s narastania po wejściu
const GAP = 15;              // s przerwy po końcu utworu
const LEVEL = 0.55;          // muzyka ciszej niż efekty
const KEY = 'glastemia.music';

export type MusicZone = 'town' | 'wild' | 'graveyard' | 'tavern';
const FILES: Record<MusicZone, [string, string]> = {
  town: ['audio/village.ogg', 'audio/village.m4a'],
  wild: ['audio/wild.ogg', 'audio/wild.mp3'],
  graveyard: ['audio/graveyard.ogg', 'audio/graveyard.mp3'],
  tavern: ['audio/tavern.ogg', 'audio/tavern.m4a'],
};
/** strefy grane w pętli (bez przerwy po końcu) */
const LOOP: MusicZone[] = ['tavern'];

class Track {
  el: HTMLAudioElement | null = null;
  fade = 0;                  // 0–1
  gapLeft = 0;               // > 0 – przerwa po końcu utworu
  restart = false;           // po przerwie zacznij od początku
  retry = 0;
  constructor(private readonly files: [string, string], private readonly loop = false) {}

  ensure(): HTMLAudioElement | null {
    if (this.el) return this.el;
    if (typeof Audio === 'undefined') return null;
    const a = new Audio();
    const ogg = a.canPlayType('audio/ogg; codecs="vorbis"');
    a.src = assetUrl(ogg ? this.files[0] : this.files[1]);
    a.preload = 'auto';
    a.loop = this.loop;
    a.volume = 0;
    a.addEventListener('ended', () => { this.gapLeft = GAP; this.restart = true; });
    this.el = a;
    return a;
  }

  update(dt: number, on: boolean, vol: number) {
    if (!on && !this.el) return;
    const a = this.ensure();
    if (!a) return;
    if (this.gapLeft > 0) { this.gapLeft = Math.max(0, this.gapLeft - dt); if (!on) this.fade = 0; return; }
    if (on) {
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
    a.volume = Math.max(0, Math.min(1, vol * LEVEL * this.fade));
  }
}

class Music {
  private readonly tracks = Object.fromEntries((Object.keys(FILES) as MusicZone[]).map((k) => [k, new Track(FILES[k], LOOP.includes(k))])) as Record<MusicZone, Track>;
  private zone: MusicZone | null = null;
  private vol = 0.6;
  private muted = false;

  constructor() {
    try {
      // dawne wspólne wyciszenie (M) zapisane przy efektach – dopóki gracz nie wybierze osobno
      this.muted = (localStorage.getItem(KEY + '.muted') ?? localStorage.getItem('glastemia.volume.muted')) === '1';
      const v = localStorage.getItem(KEY);
      if (v != null && !Number.isNaN(Number(v))) this.vol = Math.min(1, Math.max(0, Number(v)));
    } catch { /* bez pamięci – domyślna głośność */ }
  }

  /** głośność muzyki 0–1 (osobno od efektów) */
  get volume() { return this.vol; }
  setVolume(v: number) {
    this.vol = Math.min(1, Math.max(0, v));
    try { localStorage.setItem(KEY, String(this.vol)); } catch { /* bez zapisu */ }
  }

  get isMuted() { return this.muted; }
  setMuted(on: boolean) {
    this.muted = on;
    try { localStorage.setItem(KEY + '.muted', on ? '1' : '0'); } catch { /* bez zapisu */ }
  }

  /** strefa, w której jest postać (co klatkę); null – cisza */
  setZone(z: MusicZone | null) { this.zone = z; }

  /** stan do testów: utwór wioski i wszystkie strefy */
  get state() {
    const t = this.tracks.town, a = t.el;
    const zones = Object.fromEntries((Object.keys(this.tracks) as MusicZone[]).map((k) => {
      const tr = this.tracks[k];
      return [k, { playing: !!tr.el && !tr.el.paused, fade: tr.fade }];
    })) as Record<MusicZone, { playing: boolean; fade: number }>;
    return { playing: !!a && !a.paused, volume: a ? a.volume : 0, fade: t.fade, gap: t.gapLeft, inTown: this.zone === 'town', zone: this.zone, zones };
  }

  update(dt: number) {
    const vol = this.muted ? 0 : this.vol;
    for (const k of Object.keys(this.tracks) as MusicZone[]) this.tracks[k].update(dt, this.zone === k, vol);
  }
}

export const music = new Music();
