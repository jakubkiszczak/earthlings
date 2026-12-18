// Życie na morzu: od czasu do czasu w pobliżu bohatera wyskakuje mała albo duża ryba (łuk nad wodą, plusk), przepływa
// płetwa grzbietowa (mniejsza albo rekina) ze śladem na wodzie, albo wynurza się grzbiet dużej ryby. Lekkie: kilka
// sprite'ów z atlasu świata (tools/sealife.py, kierunek L/R rysowany osobno – bez odbijania), kręgi i ślad rysowane
// kodem; najwyżej MAX zdarzeń naraz, tylko na tafli morza (World.seaGlobal) i tylko w wczytanych komórkach.
import { Container, Graphics, type Sprite } from 'pixi.js';
import type { Atlas } from './atlas';
import type { World } from '../world/world';
import { depthOf } from '../world/view';

type Kind = 'jump' | 'bigjump' | 'fin' | 'shark' | 'back';
interface Ev {
  kind: Kind; t: number; dur: number;
  /** start i koniec ruchu (globalne teksele) */
  u0: number; v0: number; u1: number; v1: number;
  dir: 'L' | 'R';
  c: Container; s: Sprite; g: Graphics;
  /** plusk (skoki) */
  sp: Sprite;
}

const MAX = 4;
const RANGE = 340;                 // zasięg od bohatera (teksele) – zdarzenia na ekranie lub tuż obok
const RING = 0xd2ecf6;
const DUR: Record<Kind, number> = { jump: 0.75, bigjump: 1.05, fin: 5, shark: 6, back: 2.6 };
const DIST: Record<Kind, [number, number]> = { jump: [18, 28], bigjump: [28, 42], fin: [70, 120], shark: [110, 170], back: [14, 26] };

/** losowy rodzaj: małe skoki najczęściej; duża płetwa ('shark') tylko w testach – w grze należy do prawdziwych rekinów
 *  (src/logic/sharks.ts) */
const pickKind = (r: number): Kind => (r < 0.42 ? 'jump' : r < 0.58 ? 'bigjump' : r < 0.88 ? 'fin' : 'back');

export class SeaLife {
  private readonly evs: Ev[] = [];
  private wait = 1.5;
  /** wyłączenie (testy) */
  enabled = true;

  constructor(private readonly layer: Container, private readonly world: World, private readonly atlas: Atlas, private readonly rnd: () => number = Math.random) {}

  /** liczba widocznych zdarzeń (testy) */
  get count() { return this.evs.length; }

  /** hero – pozycja bohatera globalnie */
  update(dt: number, hero: [number, number]) {
    for (let i = this.evs.length - 1; i >= 0; i--) {
      const e = this.evs[i];
      e.t += dt;
      if (e.t >= e.dur || this.world.inInterior || !this.loaded(e.u0, e.v0)) { this.kill(i); continue; }
      this.draw(e);
    }
    if (!this.enabled || this.world.inInterior) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.6 + this.rnd() * 2.2;
    if (this.evs.length < MAX) this.spawn(hero);
  }

  /** wymuszenie zdarzenia (testy): zwraca true, gdy znalazło się miejsce na morzu */
  spawnNow(hero: [number, number], kind?: Kind): boolean { return this.spawn(hero, kind); }

  private loaded(gu: number, gv: number) {
    const C = this.world.size;
    return this.world.isLoaded(Math.floor(gu / C), Math.floor(gv / C));
  }

  private spawn(hero: [number, number], force?: Kind): boolean {
    const kind = force ?? pickKind(this.rnd());
    const [d0, d1] = DIST[kind];
    for (let k = 0; k < 8; k++) {
      const a = this.rnd() * Math.PI * 2, r = 60 + this.rnd() * (RANGE - 60);
      const u0 = hero[0] + Math.cos(a) * r, v0 = hero[1] + Math.sin(a) * r;
      const b = this.rnd() * Math.PI * 2, L = d0 + this.rnd() * (d1 - d0);
      const u1 = u0 + Math.cos(b) * L, v1 = v0 + Math.sin(b) * L;
      // cała droga na morzu, z dala od brzegu i skał (próbki co ok. 12 tekseli, z marginesem w poprzek)
      let ok = true;
      const n = Math.max(2, Math.ceil(L / 12));
      for (let i = 0; i <= n && ok; i++) {
        const u = u0 + ((u1 - u0) * i) / n, v = v0 + ((v1 - v0) * i) / n;
        ok = this.world.seaGlobal(u, v) && this.world.seaGlobal(u + 14, v) && this.world.seaGlobal(u - 14, v) && this.world.seaGlobal(u, v + 14) && this.world.seaGlobal(u, v - 14);
      }
      if (!ok) continue;
      // kierunek na ekranie (L/R) z rzutu ruchu
      const [x0] = this.world.toScreenGlobalH(u0, v0, 0), [x1] = this.world.toScreenGlobalH(u1, v1, 0);
      const dir = x1 >= x0 ? 'R' : 'L';
      const c = new Container(), g = new Graphics(), s = this.atlas.sprite(this.frameOf(kind, dir, 0)), sp = this.atlas.sprite('sea_splash0');
      sp.visible = false;
      c.addChild(g, sp, s);
      this.layer.addChild(c);
      const e: Ev = { kind, t: 0, dur: DUR[kind] * (0.85 + this.rnd() * 0.3), u0, v0, u1, v1, dir, c, s, g, sp };
      this.evs.push(e);
      this.draw(e);
      return true;
    }
    return false;
  }

  private frameOf(kind: Kind, dir: 'L' | 'R', i: number): string {
    switch (kind) {
      case 'jump': return `sea_fish_${dir}${i}`;
      case 'bigjump': return `sea_bigfish_${dir}${i}`;
      case 'fin': return `sea_fin_${dir}${i}`;
      case 'shark': return `sea_finbig_${dir}${i}`;
      default: return `sea_back_${dir}${i}`;
    }
  }

  private kill(i: number) {
    this.evs[i].c.destroy({ children: true });
    this.evs.splice(i, 1);
  }

  private draw(e: Ev) {
    const p = e.t / e.dur, W = this.world, C = W.size, h = W.info.seaH ?? 44;
    const u = e.u0 + (e.u1 - e.u0) * p, v = e.v0 + (e.v1 - e.v0) * p;
    const [x, y] = W.toScreenGlobalH(u, v, h);
    e.c.position.set(Math.round(x), Math.round(y));
    e.c.zIndex = Math.round(depthOf(u - W.cx * C, v - W.cy * C)) * 10 + 4;
    const g = e.g.clear(), s = e.s;
    const ring = (q: number, r0: number, r1: number, ox = 0, oy = 0) => {
      if (q < 0 || q > 1) return;
      const r = r0 + (r1 - r0) * q;
      g.ellipse(ox, oy, Math.round(r), Math.max(1, Math.round(r * 0.42))).stroke({ color: RING, width: 1, alpha: 0.7 * (1 - q) });
    };
    if (e.kind === 'jump' || e.kind === 'bigjump') {
      // łuk nad wodą przez środek czasu skoku; plusk na starcie i przy wpadnięciu, kręgi w miejscu wejścia
      const big = e.kind === 'bigjump', H = big ? 18 : 11, air0 = 0.15, air1 = 0.75;
      const q = (p - air0) / (air1 - air0);
      s.visible = q > 0 && q < 1;
      if (s.visible) {
        this.atlas.setFrame(s, this.frameOf(e.kind, e.dir, q < 0.36 ? 0 : q < 0.64 ? 1 : 2));
        s.position.set(0, -Math.round(Math.sin(q * Math.PI) * H) + 2);
      }
      // plusk (sprite przy wyjściu – klatki 0–1, przy wejściu – 2–3), kręgi
      const [sx0, sy0] = W.toScreenGlobalH(e.u0, e.v0, h), [sx1, sy1] = W.toScreenGlobalH(e.u1, e.v1, h);
      const ax = Math.round(sx0 - x), ay = Math.round(sy0 - y), bx = Math.round(sx1 - x), by = Math.round(sy1 - y);
      ring(p / 0.6, 2, big ? 12 : 8, ax, ay);
      ring((p - air1) / (1 - air1), 2, big ? 14 : 10, bx, by);
      // plusk z atlasu: przy wyjściu klatki 0 → 1, przy wejściu 1 → 2 → 3
      const sp = e.sp, w0 = air0 + 0.08, w1 = air1 + 0.22;
      sp.visible = p < w0 || (p > air1 && p < w1);
      if (sp.visible) {
        const k = p < w0 ? (p < w0 / 2 ? 0 : 1) : Math.min(3, 1 + Math.floor(((p - air1) / (w1 - air1)) * 3));
        this.atlas.setFrame(sp, `sea_splash${k}`);
        sp.position.set(p < w0 ? ax : bx, p < w0 ? ay : by);
      }
      return;
    }
    if (e.kind === 'back') {
      // grzbiet wynurza się i zanurza: klatki 0 → 1 → 2 → 1 → 0, wokół kręgi i piana
      const k = p < 0.18 || p > 0.86 ? 0 : p < 0.34 || p > 0.72 ? 1 : 2;
      this.atlas.setFrame(s, this.frameOf('back', e.dir, k));
      s.position.set(0, 1);
      ring(p, 8, 22);
      ring(p - 0.4, 8, 22);
      g.rect(-12, 0, 24, 1).fill({ color: 0xc4f6f2, alpha: 0.55 });
      return;
    }
    // płetwa: wynurza się na początku i chowa na końcu (3 wysokości klatek), za nią ślad – rozchodzące się „V”
    const up = Math.min(p / 0.12, (1 - p) / 0.12), big = e.kind === 'shark';
    s.visible = up > 0.1;
    this.atlas.setFrame(s, this.frameOf(e.kind, e.dir, up < 0.45 ? 0 : up < 0.8 ? 1 : 2));
    s.position.set(0, 0);
    const back = e.dir === 'R' ? -1 : 1;
    for (let i = 1; i <= 5; i++) {
      const ox = back * i * (big ? 4 : 3), spread = Math.round(i * 0.8);
      g.rect(ox, -spread, 1, 1).fill({ color: RING, alpha: 0.75 - i * 0.12 });
      g.rect(ox, spread + 1, 1, 1).fill({ color: RING, alpha: 0.75 - i * 0.12 });
    }
    g.rect(-3, 0, 7, 1).fill({ color: 0xf0fffc, alpha: 0.8 });
  }
}
