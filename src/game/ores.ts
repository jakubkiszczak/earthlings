// Złoża rudy żelaza wokół Stilden (górnictwo): naraz BALANCE.mining.deposits złóż z listy miejsc ORE_SPOTS
// (tools/ore_spots.py), sprite'y z assets/art/props/ore (3 kształty × 4 widoki, wersja pełna i wykopana – tools/forge_pack/ore.py).
// Kopanie: kilof w plecaku, F przy złożu → podejście, BALANCE.mining.time s (pasek nad złożem; minigierka – 2× szybciej),
// złoże kruszy się (gruz znika po chwili), wypada 1–3 rud. Co BALANCE.mining.respawn s pojawia się nowe złoże w wolnym miejscu.
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { assetUrl } from '../assets';
import { BALANCE } from '../data/balance';
import { ORE_SPOTS } from '../data/orespots';
import { mineOut, newOreField, tickOres, type OreField } from '../logic/mining';
import type { Rng } from '../logic/combat';
import { depthOf, VIEW } from '../world/view';
import type { World } from '../world/world';

const BASE = 48;
/** czas zanikania gruzu po wykopaniu (s) */
const RUBBLE = 6;

export interface OreRef { spot: number; gu: number; gv: number }

export class OreManager {
  readonly field: OreField;
  private tex: { full: Texture[]; mined: Texture[] }[] = [];
  private anchors: Record<string, [number, number]> = {};
  private readonly sprites = new Map<number, Sprite>();
  private readonly rubble: { s: Sprite; spot: number; t: number }[] = [];
  private readonly bar = new Graphics();
  /** złoże, które bohater kopie, i postęp 0–1 */
  mining: { ore: OreRef; p: number } | null = null;
  speed = 1;
  /** tempo z poziomu umiejętności (gatherSpeed) */
  rate = 1;

  constructor(private readonly world: World, private readonly layer: Container, private readonly rng: Rng) {
    this.field = newOreField(ORE_SPOTS.length, rng);
    this.bar.zIndex = 1e7;
  }

  async load() {
    try {
      const m = (await (await fetch(assetUrl('art/props/ore/ore.json'))).json()) as { anchors: Record<string, [number, number]> };
      this.anchors = m.anchors;
      const one = async (n: string) => {
        const img = new Image(); img.src = assetUrl(`art/props/ore/${n}.png`); await img.decode();
        const t = Texture.from(img); t.source.scaleMode = 'nearest'; return t;
      };
      for (let k = 0; k < 3; k++) {
        const full = await Promise.all([1, 2, 3, 4].map((v) => one(`ore_${k}_full_${v}`)));
        const mined = await Promise.all([1, 2, 3, 4].map((v) => one(`ore_${k}_mined_${v}`)));
        this.tex.push({ full, mined });
      }
    } catch (e) { console.warn('Złoża rudy: brak grafik', e); }
  }

  ref(spot: number): OreRef { const [gu, gv] = ORE_SPOTS[spot]; return { spot, gu, gv }; }
  active(): OreRef[] { return this.field.active.map((s) => this.ref(s)); }
  isActive(o: OreRef) { return this.field.active.includes(o.spot); }

  private sprite(spot: number, mined: boolean): Sprite | null {
    const [, , shape] = ORE_SPOTS[spot];
    const T = this.tex[shape];
    if (!T) return null;
    const s = new Sprite(T.full[0]);
    const a = this.anchors[String(shape)] ?? [24, 30];
    s.anchor.set(a[0] / T.full[0].width, a[1] / T.full[0].height);
    s.label = mined ? 'mined' : 'full';
    this.layer.addChild(s);
    return s;
  }

  start(o: OreRef, rate = 1) { this.rate = rate; this.mining = { ore: o, p: 0 }; this.speed = 1; }
  cancel() { this.mining = null; this.bar.clear(); this.bar.removeFromParent(); }

  /** kopanie: zwraca wykopane złoże (pasek doszedł do końca) */
  mine(dt: number): OreRef | null {
    const m = this.mining;
    if (!m) return null;
    if (!this.isActive(m.ore)) { this.cancel(); return null; }
    m.p = Math.min(1, m.p + (dt * this.speed * this.rate) / BALANCE.mining.time);
    const s = this.sprites.get(m.ore.spot);
    if (s) {
      if (this.bar.parent !== this.layer) this.layer.addChild(this.bar);
      const w = 30;
      this.bar.position.set(Math.round(s.x), Math.round(s.y - s.height * s.anchor.y - 8));
      this.bar.clear()
        .rect(-w / 2 - 1, -1, w + 2, 6).fill(0x0a0706)
        .rect(-w / 2, 0, w, 4).fill(0x3a1a12)
        .rect(-w / 2, 0, Math.round(w * (1 - m.p)), 4).fill(0xd8803a)
        .rect(-w / 2, 0, Math.round(w * (1 - m.p)), 1).fill(0xffc890);
    }
    if (m.p < 1) return null;
    const o = m.ore;
    this.cancel();
    mineOut(this.field, o.spot);
    const full = this.sprites.get(o.spot);
    if (full) { full.destroy(); this.sprites.delete(o.spot); }
    const rb = this.sprite(o.spot, true);
    if (rb) this.rubble.push({ s: rb, spot: o.spot, t: 0 });
    return o;
  }

  /** co klatkę: nowe złoża, położenie, widok, zanikanie gruzu; hero – pozycja globalna (nowe złoże nie tuż obok) */
  update(dt: number, hero: [number, number]) {
    tickOres(this.field, dt, ORE_SPOTS.length, this.rng,
      (i) => Math.hypot(ORE_SPOTS[i][0] - hero[0], ORE_SPOTS[i][1] - hero[1]) < 200 || this.rubble.some((rb) => rb.spot === i));
    const C = this.world.size, r = VIEW.r, inside = this.world.inInterior;
    for (const spot of this.field.active) if (!this.sprites.has(spot)) { const s = this.sprite(spot, false); if (s) this.sprites.set(spot, s); }
    const place = (s: Sprite, spot: number, mined: boolean) => {
      const [gu, gv, shape, side] = ORE_SPOTS[spot];
      const on = !inside && this.world.isLoaded(Math.floor(gu / C), Math.floor(gv / C));
      s.visible = on;
      if (!on) return;
      const T = this.tex[shape], k = (side - r + 8) % 4;
      const t = mined ? T.mined[k] : T.full[k];
      if (s.texture !== t) s.texture = t;
      const [x, y] = this.world.toScreenGlobalH(gu, gv, this.world.heightGlobal(gu, gv) || BASE);
      s.position.set(Math.round(x), Math.round(y));
      s.zIndex = Math.round(depthOf(gu - this.world.cx * C, gv - this.world.cy * C)) * 10 + 1;
    };
    for (const [spot, s] of this.sprites) place(s, spot, false);
    for (let i = this.rubble.length - 1; i >= 0; i--) {
      const rb = this.rubble[i];
      rb.t += dt;
      place(rb.s, rb.spot, true);
      rb.s.alpha = rb.t > RUBBLE - 1.5 ? Math.max(0, (RUBBLE - rb.t) / 1.5) : 1;
      if (rb.t >= RUBBLE) { rb.s.destroy(); this.rubble.splice(i, 1); }
    }
  }
}
