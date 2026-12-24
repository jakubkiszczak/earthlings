// Efekty dźwiękowe syntetyzowane na żywo (Web Audio) – bez plików, bez licencji. Kontekst audio powstaje przy pierwszym
// kliknięciu / klawiszu (wymóg przeglądarek). Głośność 0–1 w localStorage („glastemia.volume”), wyciszenie
// samych efektów („glastemia.volume.muted”) – w ustawieniach; muzyka ma własne (src/audio/music.ts).

export type SfxName =
  | 'swing' | 'hit' | 'bow' | 'skill' | 'hurt' | 'dodge' | 'death' | 'levelup' | 'coin' | 'pickup' | 'potion' | 'dash' | 'parry' | 'quake' | 'hoof'
  | 'heal' | 'click' | 'die_wolf' | 'die_pirate' | 'die_pirate_ship' | 'die_skeleton' | 'die_zombie' | 'die_spider' | 'die_golem' | 'die_bandit' | 'die_vampire' | 'die_wraith' | 'die_bat' | 'die_butterfly' | 'die_goblin' | 'die_goblin_sniper' | 'die_goblin_shaman' | 'die_scorpion' | 'die_worm' | 'spit' | 'splat' | 'burrow' | 'die_shark' | 'bite' | 'squeak' | 'splash' | 'splash_big' | 'magic' | 'fire' | 'mshield' | 'absorb';

import { assetUrl } from '../assets';

/** nagrane efekty z paczki dzwieki_glastemia (assets/audio/sfx: ogg, dla Safari m4a) */
export type SampleName =
  | 'miecz_zamach' | 'miecz_cios' | 'luk_strzal' | 'wilk_warczenie' | 'wilk_atak' | 'wilk_smierc'
  | 'szkielet_krok' | 'szkielet_smierc' | 'zombie_jek' | 'zombie_smierc'
  | 'tree_chop_1' | 'tree_chop_2' | 'tree_chop_3' | 'tree_fall'
  // czary czarodzieja (paczki glastemia_czary_czarodzieja_1, glastemia_teleport_czarodzieja) – zsynchronizowane z animacją
  | 'magic_bolt' | 'firebolt' | 'magic_shield' | 'teleport_blink'
  // Tavern Siege (paczka karczma_dzwieki, tylko m4a – `afconvert` z WAV paczki)
  | TsSample;
export const TS_SAMPLES = ['ts_karta_zagranie', 'ts_atak_katapulta', 'ts_atak_taran', 'ts_atak_strzaly', 'ts_atak_oddzial',
  'ts_budowa_mlotki', 'ts_budowa_kamien', 'ts_budowa_ukonczona', 'ts_zasoby_kopalnia', 'ts_zasoby_monety', 'ts_zasoby_drewno',
  'ts_zasoby_mana', 'ts_czar_ogolny', 'ts_czar_ogien', 'ts_czar_lod', 'ts_czar_klatwa', 'ts_czar_oslona', 'ts_wynik_trafienie_wiezy'] as const;
export type TsSample = (typeof TS_SAMPLES)[number];
const SAMPLES: SampleName[] = ['miecz_zamach', 'miecz_cios', 'luk_strzal', 'wilk_warczenie', 'wilk_atak', 'wilk_smierc',
  'szkielet_krok', 'szkielet_smierc', 'zombie_jek', 'zombie_smierc', 'tree_chop_1', 'tree_chop_2', 'tree_chop_3', 'tree_fall',
  'magic_bolt', 'firebolt', 'magic_shield', 'teleport_blink', ...TS_SAMPLES];
/** efekt syntetyczny → nagranie (gdy wczytane) */
const SYNTH_TO_SAMPLE: Partial<Record<SfxName, SampleName>> = {
  swing: 'miecz_zamach', hit: 'miecz_cios', bow: 'luk_strzal', die_wolf: 'wilk_smierc', die_skeleton: 'szkielet_smierc', die_zombie: 'zombie_smierc', die_spider: 'wilk_smierc', die_golem: 'ts_wynik_trafienie_wiezy',
};
/** zasięg słyszalności dźwięków potworów (jednostki świata) */
const HEAR = 420;

const KEY = 'glastemia.volume';
const MIN_GAP = 0.035;           // ten sam dźwięk nie częściej niż co 35 ms (np. podwójny strzał, wiele trafień)

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private last = new Map<string, number>();
  private vol = 0.6;
  private muted = false;
  private readonly buffers = new Map<SampleName, AudioBuffer>();
  private loading = false;

  constructor() {
    try {
      const v = localStorage.getItem(KEY);
      if (v != null && !Number.isNaN(Number(v))) this.vol = Math.min(1, Math.max(0, Number(v)));
      this.muted = localStorage.getItem(KEY + '.muted') === '1';
    } catch { /* brak dostępu do pamięci – domyślna głośność */ }
    if (typeof window !== 'undefined') {
      const unlock = () => { this.ensure(); void this.ctx?.resume(); };
      window.addEventListener('pointerdown', unlock, { capture: true });
      window.addEventListener('keydown', unlock, { capture: true });
    }
  }

  get volume() { return this.vol; }
  get isMuted() { return this.muted; }

  setVolume(v: number) {
    this.vol = Math.min(1, Math.max(0, v));
    if (this.master) this.master.gain.value = this.muted ? 0 : this.vol;
    try { localStorage.setItem(KEY, String(this.vol)); } catch { /* bez zapisu */ }
  }

  /** wyciszenie samych efektów (walka, umiejętności, interfejs) – muzyka gra dalej */
  setMuted(on: boolean) {
    this.muted = on;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.vol;
    try { localStorage.setItem(KEY + '.muted', this.muted ? '1' : '0'); } catch { /* bez zapisu */ }
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AC = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.vol;
      this.master.connect(this.ctx.destination);
      void this.loadSamples();
      const n = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, n, n);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    } catch { this.ctx = null; }
    return this.ctx;
  }

  /** wczytanie nagrań (raz, po utworzeniu kontekstu audio); ogg, a gdy przeglądarka go nie dekoduje – m4a */
  private async loadSamples() {
    if (this.loading || !this.ctx) return;
    this.loading = true;
    const c = this.ctx;
    await Promise.all(SAMPLES.map(async (n) => {
      for (const ext of n.startsWith('ts_') ? ['m4a'] : ['ogg', 'm4a']) {
        try {
          const r = await fetch(assetUrl(`audio/sfx/${n}.${ext}`));
          if (!r.ok) continue;
          this.buffers.set(n, await c.decodeAudioData(await r.arrayBuffer()));
          return;
        } catch { /* następny format */ }
      }
    }));
  }

  /** czy nagranie jest gotowe (do testów) */
  hasSample(n: SampleName) { return this.buffers.has(n); }

  /**
   * nagranie z losową wysokością (0,92–1,08) i głośnością (0,85–1); dist – odległość źródła od gracza (ciszej z dala,
   * poza zasięgiem nic); exact – bez losowania wysokości. Zwraca false, gdy nagranie nie jest wczytane.
   */
  sample(n: SampleName, gain = 1, dist = 0, exact = false): boolean {
    const c = this.ensure(), b = this.buffers.get(n);
    if (!c || !b || !this.master || this.muted || this.vol <= 0 || c.state !== 'running') return !!b;
    if (dist > HEAR) return true;
    const now = c.currentTime, l = this.last.get(n) ?? -1;
    if (now - l < MIN_GAP) return true;
    this.last.set(n, now);
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = b;
    src.playbackRate.value = exact ? 1 : 0.92 + Math.random() * 0.16;          // exact – czary: zgranie z animacją
    g.gain.value = gain * (exact ? 1 : 0.85 + Math.random() * 0.15) * Math.max(0, 1 - dist / HEAR) ** 1.5;
    src.connect(g).connect(this.master);
    src.start();
    return true;
  }

  /** ton: kształt fali, częstotliwość od–do, czas, głośność, opóźnienie */
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain: number, delay = 0, attack = 0.005) {
    const c = this.ctx!, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master!);
    o.start(t); o.stop(t + dur + 0.02);
  }

  /** szum przez filtr pasmowy (świst, uderzenie, chrzęst) */
  private noise(f0: number, f1: number, dur: number, gain: number, delay = 0, q = 1.2) {
    const c = this.ctx!, t = c.currentTime + delay;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf;
    f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master!);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  play(name: SfxName, dist = 0) {
    const smp = SYNTH_TO_SAMPLE[name];
    if (smp && this.buffers.has(smp)) { this.sample(smp, name === 'swing' ? 0.7 : 0.9, dist); return; }
    const c = this.ensure();
    if (!c || !this.master || this.muted || this.vol <= 0 || c.state !== 'running') return;
    const now = c.currentTime, l = this.last.get(name) ?? -1;
    if (now - l < MIN_GAP) return;
    this.last.set(name, now);
    switch (name) {
      case 'swing': this.noise(2200, 600, 0.14, 0.25, 0, 0.8); break;
      case 'hit': this.tone('sine', 150, 55, 0.12, 0.5); this.noise(1800, 400, 0.06, 0.3); break;
      case 'bow': this.tone('triangle', 260, 170, 0.18, 0.28); this.noise(3200, 1200, 0.05, 0.18, 0, 3); break;
      case 'magic': this.tone('sine', 880, 440, 0.16, 0.14); this.noise(2600, 1400, 0.1, 0.1, 0, 2); break;
      case 'fire': this.noise(600, 200, 0.45, 0.32, 0, 0.6); this.tone('sawtooth', 160, 70, 0.3, 0.08); break;
      case 'mshield': [392, 523, 784].forEach((f, i) => this.tone('sine', f, f * 1.01, 0.5, 0.1, i * 0.06)); this.noise(3000, 6000, 0.4, 0.06, 0, 1.5); break;
      case 'absorb': this.tone('sine', 1200, 700, 0.12, 0.1); break;
      case 'skill': this.noise(900, 3600, 0.22, 0.2, 0, 0.7); this.tone('sine', 660, 1320, 0.25, 0.12, 0.03); break;
      case 'hurt': this.tone('square', 190, 110, 0.14, 0.14); this.noise(700, 300, 0.08, 0.2); break;
      case 'dodge': this.noise(3000, 5000, 0.1, 0.12, 0, 2); break;
      case 'hoof': this.tone('sine', 170, 80, 0.06, 0.16); this.noise(900, 400, 0.04, 0.09, 0, 1.5); break;
      case 'dash': this.noise(500, 2600, 0.2, 0.2, 0, 0.6); break;
      // parowanie mieczem: metaliczne „dzyń” (dwa nieharmoniczne tony) + krótki zgrzyt
      // trzęsienie ziemi: niski grzmot i chrzęst kamieni
      case 'quake': this.tone('sawtooth', 70, 38, 0.9, 0.22); this.noise(260, 90, 1.0, 0.35, 0, 0.5); this.noise(1400, 500, 0.4, 0.12, 0.15, 1.5); break;
      case 'parry': this.tone('triangle', 1760, 1700, 0.28, 0.16); this.tone('sine', 2490, 2440, 0.22, 0.1, 0.005); this.noise(4200, 2600, 0.06, 0.2, 0, 4); break;
      case 'death':
        [392, 330, 262, 196].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.35, 0.18, i * 0.18));
        break;
      case 'levelup':
        [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.2, i * 0.09));
        this.tone('sine', 1568, 1568, 0.5, 0.08, 0.36);
        break;
      case 'heal': [587, 740, 880].forEach((f, i) => this.tone('sine', f, f * 1.01, 0.3, 0.14, i * 0.07)); break;
      case 'coin': this.tone('sine', 1320, 1320, 0.07, 0.16); this.tone('sine', 1760, 1760, 0.12, 0.14, 0.05); break;
      case 'pickup': this.tone('triangle', 520, 880, 0.1, 0.16); break;
      case 'potion':
        for (let i = 0; i < 4; i++) { const f = 350 + Math.random() * 300; this.tone('sine', f, f * 1.8, 0.07, 0.12, i * 0.06); }
        break;
      case 'click': this.tone('square', 900, 700, 0.03, 0.05); break;
      // pływanie: plusk ramienia (szum wody), wejście do wody – mocniejszy plusk z bulgotem
      case 'splash': this.noise(1400 + Math.random() * 600, 380, 0.22, 0.13, 0, 0.9); this.noise(3200, 1800, 0.08, 0.05, 0.03, 2); break;
      case 'splash_big':
        this.noise(900, 220, 0.45, 0.28, 0, 0.7); this.noise(2600, 900, 0.25, 0.12, 0.05, 1.5);
        for (let i = 0; i < 4; i++) this.tone('sine', 300 + Math.random() * 200, 700, 0.06, 0.05, 0.12 + i * 0.07);
        break;
      case 'die_wolf': this.tone('sawtooth', 700, 220, 0.45, 0.12); this.noise(900, 300, 0.3, 0.08); break;
      case 'die_skeleton':
        for (let i = 0; i < 7; i++) this.noise(2500 + Math.random() * 2500, 1500, 0.04, 0.22, i * 0.045 + Math.random() * 0.02, 4);
        break;
      case 'die_spider': this.noise(1400, 500, 0.35, 0.1); break;
      case 'die_golem': this.noise(300, 80, 0.9, 0.18); this.tone('sine', 80, 40, 0.8, 0.14); break;
      case 'die_bandit': this.tone('sawtooth', 210, 95, 0.32, 0.12); this.noise(700, 250, 0.22, 0.1); this.noise(220, 90, 0.2, 0.2, 0.34); break;   // okrzyk i upadek
      // wampir: zawodzenie i szelest popiołu; upiór: opadający jęk; nietoperz: pisk; gobliny: krótki skrzek
      case 'die_vampire': this.tone('sawtooth', 520, 90, 0.9, 0.13); this.noise(2600, 500, 1.0, 0.12, 0.35); break;
      case 'die_wraith': this.tone('sine', 900, 160, 1.1, 0.14); this.tone('sine', 915, 150, 1.1, 0.1); this.noise(1800, 400, 0.9, 0.06, 0.1); break;
      case 'die_bat': this.tone('square', 2600, 1200, 0.16, 0.05); this.noise(900, 300, 0.12, 0.08, 0.12); break;
      case 'die_butterfly': this.tone('sine', 1500, 2600, 0.12, 0.05); this.tone('sine', 2100, 3200, 0.14, 0.04, 0.06); this.noise(5200, 3200, 0.22, 0.03, 0.03); break;   // cichy trzepot i pyłek
      case 'squeak': this.tone('square', 2300 + Math.random() * 500, 3000, 0.06, 0.035); this.tone('square', 2900, 2200, 0.06, 0.03, 0.07); break;
      case 'die_goblin': case 'die_goblin_sniper': case 'die_goblin_shaman':
        this.tone('sawtooth', 620, 240, 0.28, 0.1); this.tone('square', 470, 180, 0.24, 0.05, 0.05); this.noise(300, 100, 0.2, 0.16, 0.3); break;
      case 'die_scorpion': this.noise(2600, 700, 0.5, 0.14); this.tone('square', 320, 90, 0.35, 0.06); break;
      case 'die_worm': this.tone('sawtooth', 150, 38, 1.3, 0.18); this.noise(500, 90, 1.2, 0.18, 0.1); break;
      case 'spit': this.noise(700, 1900, 0.28, 0.16); this.tone('sine', 190, 90, 0.3, 0.12); break;
      case 'splat': this.noise(1500, 260, 0.35, 0.2); this.tone('sine', 140, 60, 0.2, 0.1); break;
      case 'burrow': this.noise(1100, 420, 0.5, 0.13); break;
      case 'die_pirate': this.noise(1800, 500, 0.35, 0.22, 0, 1.2); this.tone('triangle', 240, 60, 0.5, 0.16); break;
      case 'die_pirate_ship': this.noise(500, 90, 1.6, 0.4, 0, 0.6); this.noise(1400, 300, 0.5, 0.25, 0.1, 1); this.tone('sine', 90, 34, 1.4, 0.24); break;
      case 'die_shark': this.noise(700, 160, 0.6, 0.28, 0, 0.7); this.tone('sine', 120, 45, 0.5, 0.2); break;
      // ugryzienie rekina: kłapnięcie i wzburzona woda
      case 'bite': this.noise(2400, 500, 0.07, 0.35, 0, 2); this.tone('square', 130, 60, 0.12, 0.18); this.noise(900, 220, 0.45, 0.26, 0.05, 0.7); break;
      case 'die_zombie': this.tone('sawtooth', 110, 60, 0.6, 0.16); this.noise(400, 150, 0.5, 0.12, 0.05); break;
    }
  }
}

export const sfx = new Sfx();
