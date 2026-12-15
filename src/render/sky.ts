// Tło: w menu ciemne niebo z migoczącymi gwiazdami; w grze (za krawędzią świata) – morze mgły zamiast pustki
// (chmury z `cloudTexture` jak bariera mgły, dwie warstwy z paralaksą; urwiska na krańcu świata giną w mgle).
// W układzie ekranu; noc Przesmyku przyciemnia i sinieje także mgłę (`night`).
import { Container, Graphics, TilingSprite } from 'pixi.js';
import { cloudTexture } from './fog';

interface Star { x: number; y: number; s: number; ph: number; sp: number; c: number }

const COLORS = [0xffffff, 0xcfe4ff, 0xfff2c8, 0xa8c8ff];

export class Sky {
  readonly view = new Container();
  private readonly bg = new Graphics();
  private readonly g = new Graphics();
  private readonly stars: Star[] = [];
  private w = 0;
  private h = 0;
  private fogOn = false;
  private readonly fogBg = new Graphics();
  private fogA: TilingSprite | null = null;
  private fogB: TilingSprite | null = null;
  private readonly fogView = new Container();

  constructor() {
    this.view.addChild(this.bg, this.g, this.fogView);
    this.fogView.visible = false;
    // gwiazdy w kafelku 1024×1024 powtarzanym na ekranie (deterministycznie)
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 260; i++) {
      this.stars.push({
        x: rnd() * 1024, y: rnd() * 1024, s: rnd() < 0.12 ? 2 : 1,
        ph: rnd() * Math.PI * 2, sp: 0.6 + rnd() * 2.2, c: COLORS[Math.floor(rnd() * COLORS.length)],
      });
    }
  }

  /** tryb gry: mgła zamiast gwiazd */
  set fog(on: boolean) {
    if (on === this.fogOn) return;
    this.fogOn = on;
    if (on && !this.fogA) {
      const tex = cloudTexture();
      this.fogA = new TilingSprite({ texture: tex, width: 64, height: 64 });
      this.fogB = new TilingSprite({ texture: tex, width: 64, height: 64 });
      this.fogB.alpha = 0.7;
      this.fogView.addChild(this.fogBg, this.fogB, this.fogA);
      this.w = -1;
    }
    this.fogView.visible = on;
    this.bg.visible = this.g.visible = !on;
    if (!on) this.g.clear();
  }

  /** noc 0..1: mgła ciemnieje i sinieje jak świat pod filtrem nocy */
  set night(k: number) {
    const r = Math.round(255 * (1 - 0.55 * k)), g = Math.round(255 * (1 - 0.5 * k)), b = Math.round(255 * (1 - 0.3 * k));
    this.fogView.tint = (r << 16) | (g << 8) | b;
  }

  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    if (this.fogA && this.fogB) {
      this.fogA.width = this.fogB.width = w; this.fogA.height = this.fogB.height = h;
      // mgła w dole jaśniejsza (pasy bez rozmycia) – jak opar nad doliną
      const fb = this.fogBg.clear(), bands = 10;
      for (let i = 0; i < bands; i++) {
        const k = i / (bands - 1);
        const r = Math.round(104 + 52 * k), gg = Math.round(124 + 50 * k), b = Math.round(140 + 44 * k);
        fb.rect(0, Math.floor((h * i) / bands), w, Math.ceil(h / bands) + 1).fill((r << 16) | (gg << 8) | b);
      }
    }
    this.bg.clear();
    // pasy gradientu (pikselowo, bez rozmycia)
    const bands = 12;
    for (let i = 0; i < bands; i++) {
      const k = i / (bands - 1);
      const r = Math.round(6 + 8 * k), gg = Math.round(8 + 10 * k), b = Math.round(20 + 22 * k);
      this.bg.rect(0, Math.floor((h * i) / bands), w, Math.ceil(h / bands) + 1).fill((r << 16) | (gg << 8) | b);
    }
  }

  /** t – czas, (px, py) – przesunięcie kamery w pikselach ekranu (paralaksa 10%) */
  update(t: number, px: number, py: number, scale: number) {
    if (this.fogOn && this.fogA && this.fogB) {
      // skala całkowita (jak świat), paralaksa: bliższa warstwa 50%, dalsza 25%, powolny dryf
      const s = Math.max(1, Math.round(scale));
      this.fogA.tileScale.set(s); this.fogB.tileScale.set(s * 2);
      this.fogA.tilePosition.set(Math.round(px * 0.5 + t * 6 * s), Math.round(py * 0.5 + t * 2 * s));
      this.fogB.tilePosition.set(Math.round(px * 0.25 - t * 3 * s), Math.round(py * 0.25 + t * 1.5 * s));
      return;
    }
    const g = this.g.clear();
    const s = Math.max(1, Math.round(scale / 2));
    const ox = (((px * 0.1) % 1024) + 1024) % 1024, oy = (((py * 0.1) % 1024) + 1024) % 1024;
    for (let ty = -1024; ty < this.h + 1024; ty += 1024) for (let tx = -1024; tx < this.w + 1024; tx += 1024) {
      for (const st of this.stars) {
        const x = Math.round(st.x + tx + ox), y = Math.round(st.y + ty + oy);
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
        const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * st.sp + st.ph));
        g.rect(x, y, st.s * s, st.s * s).fill({ color: st.c, alpha: a });
      }
    }
  }
}
