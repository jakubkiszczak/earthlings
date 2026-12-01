// Efekty czarów czarodzieja z paczek glastemia_czary_czarodzieja_1 i glastemia_teleport_czarodzieja (assets/art/fx/spells/):
// osie czasu (spells.json: klatki czarodzieja, ładowanie na krysztale laski, pocisk w 16 kierunkach, wybuch, tarcza)
// i jednorazowe animacje w świecie. Logika czarów (obrażenia, mana, czas rzucania) – PlayerCombat.
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { loadImage } from '../assets';
import { artUrl } from '../ui/art';

export type SpellId = 'magic_bolt' | 'firebolt' | 'magic_shield' | 'earthquake';
type Caster = [number, number | 'idle'][];
export interface SpellDef {
  sound: string; sound_length: number;
  caster: Caster;
  charge_fx?: { sheet: string; start: number; end: number; frames: number };
  projectile?: { sheet: string; spawn: number; spawn_frame: number; flight: number; fps: number; angles: number; cell: [number, number] };
  impact?: { sheet: string; t: number; frames: number; fps: number; cell: [number, number]; target_offset: [number, number] };
  /** trzęsienie ziemi: chwila uderzenia laską w ziemię (s) */
  quake?: { t: number };
  shield?: {
    form: { sheet: string; start: number; end: number; frames: number }; activate: { sheet: string; t: number; frames: number; fps: number };
    loop: { sheet: string; frames: number; fps: number }; hit: { sheet: string; frames: number; fps: number };
    break: { sheet: string; frames: number; fps: number }; cell: [number, number]; anchor_in_character_cell: [number, number];
  };
}
export interface SpellsMeta { spells: Record<Exclude<SpellId, 'earthquake'>, SpellDef> }

/** Trzęsienie ziemi (nie ma go w paczce): klatki jak przy tarczy – laska w górę (10, 11), uderzenie w ziemię (12) w 1 s */
export const QUAKE_DEF: SpellDef = {
  sound: '', sound_length: 1.2,
  caster: [[0, 10], [0.55, 11], [0.85, 12], [1.15, 13], [1.35, 'idle']],
  charge_fx: { sheet: 'fx_magicbolt_charge', start: 0, end: 0.85, frames: 6 },
  quake: { t: 1 },
};

/** klatka arkusza postaci z paczki (indeks 0–14) → nazwa klatki bohatera */
export const FRAME_NAME: Record<number, string> = { 0: 'idle0', 6: 'atk0', 7: 'atk1', 10: 'pow0', 11: 'pow1', 12: 'pow2', 13: 'pow3' };

/** klatka czarodzieja w chwili t osi czasu (spells.js → casterFrameAt) */
export function casterFrameAt(sp: SpellDef, t: number): number | 'idle' {
  let f: number | 'idle' = 'idle';
  for (const [tt, fr] of sp.caster) if (t >= tt) f = fr;
  return f;
}

/** kiedy czarodziej wraca do stania (koniec animacji rzucania) */
export const casterEnd = (sp: SpellDef) => sp.caster[sp.caster.length - 1][0];

/** wiersz arkusza pocisku dla kierunku ekranowego (0 = wschód, zgodnie z ruchem wskazówek, co 22,5°) */
export const projectileRow = (dx: number, dy: number, angles = 16) =>
  ((Math.round(Math.atan2(dy, dx) / ((2 * Math.PI) / angles)) % angles) + angles) % angles;

const SHEETS = ['fx_magicbolt_charge', 'fx_magicbolt_projectile', 'fx_magicbolt_impact', 'fx_firebolt_charge', 'fx_firebolt_projectile',
  'fx_firebolt_impact', 'fx_shield_form', 'fx_shield_activate', 'fx_shield_loop', 'fx_shield_hit', 'fx_shield_break', 'fx_teleport_ground'];

/** jednorazowa animacja w świecie (wybuch, krąg teleportu) */
interface OneShot { s: Sprite; frames: Texture[]; fps: number; t: number }

export class SpellFx {
  meta: SpellsMeta | null = null;
  private readonly tex = new Map<string, Texture>();
  private readonly shots: OneShot[] = [];

  constructor(private readonly layer: Container) {}

  get ready() { return !!this.meta; }

  async load(): Promise<void> {
    const url = artUrl('fx/spells/spells.json');
    if (!url) return;
    try {
      const meta = (await (await fetch(url)).json()) as SpellsMeta;
      await Promise.all(SHEETS.map(async (n) => {
        const u = artUrl(`fx/spells/${n}.png`);
        if (!u) throw new Error(n);
        const t = Texture.from(await loadImage(u));
        t.source.scaleMode = 'nearest';
        this.tex.set(n, t);
      }));
      this.meta = meta;
    } catch (e) { console.warn('Efekty czarów niedostępne – zostają rysowane kodem', e); }
  }

  /** klatki paska (kolumny) – w wierszu row, komórka w × h */
  frames(sheet: string, w: number, h: number, row = 0): Texture[] {
    const base = this.tex.get(sheet);
    if (!base) return [];
    const n = Math.floor(base.width / w), out: Texture[] = [];
    for (let i = 0; i < n; i++) out.push(new Texture({ source: base.source, frame: new Rectangle(i * w, row * h, w, h) }));
    return out;
  }

  /** nowy sprite efektu (środek jako kotwica), na warstwie świata */
  sprite(z: number): Sprite {
    const s = new Sprite();
    s.anchor.set(0.5);
    s.zIndex = z;
    this.layer.addChild(s);
    return s;
  }

  /** odtwórz raz animację z paska w punkcie ekranu świata */
  play(sheet: string, w: number, h: number, x: number, y: number, fps: number, z: number) {
    const frames = this.frames(sheet, w, h);
    if (!frames.length) return;
    const s = this.sprite(z);
    s.texture = frames[0];
    s.position.set(Math.round(x), Math.round(y));
    this.shots.push({ s, frames, fps, t: 0 });
  }

  update(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const o = this.shots[i], f = Math.floor((o.t += dt) * o.fps);
      if (f >= o.frames.length) { o.s.destroy(); this.shots.splice(i, 1); } else o.s.texture = o.frames[f];
    }
  }

  /** przesunięcie efektów przy przejściu do sąsiedniej komórki (piksele ekranu świata) */
  shift(dx: number, dy: number) { for (const o of this.shots) o.s.position.set(o.s.x + dx, o.s.y + dy); }
}
