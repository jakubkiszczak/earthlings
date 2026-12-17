// Kruki krążące nad klifem Meadows i górami północy (Spider Hollows, Shadow Pass). Sylwetka rysowana kodem
// piksel po pikselu (bez obracania sprite'ów – osobna klatka dla każdego z 16 kierunków lotu i 4 faz skrzydeł),
// lot po okręgach na wysokości 90–170 px nad dnem doliny (140–220 bezwzględnie), raz machają skrzydłami, raz szybują. Warstwa nad obiektami
// świata (w kontenerze nocy – w Przesmyku ciemnieją razem ze światem).
import { Container, Sprite, Texture } from 'pixi.js';
import type { World } from '../world/world';

const DIRS = 16, FLAPS = 4, CW = 32, CH = 24;
const PAL = [[10, 10, 16], [20, 21, 33], [34, 36, 52], [56, 60, 82], [86, 92, 120]];
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
/** fazy skrzydeł: rozpiętość i uniesienie końców (px ekranu); 0 – szybowanie (lekki „V”), 1 – w górze, 2 – poziomo, 3 – w dole */
const SPAN = [13, 10.5, 12.5, 10];
const LIFT = [1.5, 5, 0, -3.5];

/** klatka kruka: kierunek lotu (0..15, 0 = w prawo ekranu, zgodnie z ruchem wskazówek), faza skrzydeł.
 *  Kształt w układzie ptaka (a – wzdłuż, b – w poprzek, w pikselach), próbkowany gęsto i rzutowany na ekran
 *  (płaszczyzna lotu spłaszczona ×0,6 jak teren w izometrii) – ostre piksele w każdym kierunku. */
export function ravenFrame(dir: number, flap: number): Texture {
  const c = document.createElement('canvas');
  c.width = CW; c.height = CH;
  const ctx = c.getContext('2d')!, img = ctx.createImageData(CW, CH);
  const ang = (dir / DIRS) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
  const S = SPAN[flap], L = LIFT[flap];
  const tone = new Float32Array(CW * CH).fill(-1);
  const put = (a: number, b: number, f: number, lift = 0) => {
    const x = Math.round(CW / 2 + a * ca - b * sa - 0.5), y = Math.round(CH / 2 + (a * sa + b * ca) * 0.6 - lift - 0.5);
    if (x < 0 || y < 0 || x >= CW || y >= CH) return;
    const o = y * CW + x;
    tone[o] = Math.max(tone[o], f);
  };
  for (let a = -12; a <= 12; a += 0.2) for (let b = -S - 1; b <= S + 1; b += 0.2) {
    const ab = Math.abs(b);
    // tułów, głowa, dziób, klinowy ogon
    if ((a / 5.5) ** 2 + (b / 2.1) ** 2 <= 1) put(a, b, 1.6 - b * 0.3);
    else if ((a - 6.2) ** 2 + b * b <= 3.2) put(a, b, 2.1);
    else if (a > 7.6 && a < 9.6 && ab < 0.9 - (a - 7.6) * 0.4) put(a, b, 3.2);
    else if (a < -5 && a > -10 && ab < 1 + (-5 - a) * 0.38 && !(a < -9 && ab < 0.6)) put(a, b, 1.1);
    // skrzydła: od barku po końce lotek, odchylone do tyłu; końce unoszą się (machanie)
    if (ab >= 1.4 && ab <= S) {
      const k = (ab - 1.4) / (S - 1.4);
      const front = 2.4 - 2.2 * k, back = -2.4 - 1.6 * k + (k > 0.8 ? (k - 0.8) * 9 : 0);
      if (a <= front && a >= back) {
        // palce lotek: na końcu skrzydła wcięcia między piórami
        if (k > 0.78 && a < front - 0.8 && Math.round((a - back) * 1.1) % 2 === 1) continue;
        const lift = L * Math.pow(k, 1.3);
        put(a, b, a > front - 1 ? 3 : 1.4 - 0.4 * k + (b < 0 ? 0.5 : 0), lift);
      }
    }
  }
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const f = tone[y * CW + x];
    if (f < 0) continue;
    const t = Math.max(0, Math.min(PAL.length - 1, Math.floor(f + BAYER[y % 4][x % 4] / 16)));
    const o = (y * CW + x) * 4, p = PAL[t];
    img.data[o] = p[0]; img.data[o + 1] = p[1]; img.data[o + 2] = p[2]; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = Texture.from(c);
  tex.source.scaleMode = 'nearest';
  return tex;
}

interface Raven { sp: Sprite; cu: number; cv: number; r: number; h: number; w: number; ph: number; flapT: number; glide: number; seed: number }

/** miejsca krążenia (globalnie, cellSize = C): klif na północnym krańcu i kotliny północy; szczyty gór – world.json (peaks) */
const SPOTS = (C: number): [number, number, number][] => [
  [C + 360, -C + 60, 2], [C + 1020, -C + 40, 2], [600, -C + 40, 1], [2 * C + 700, -C + 50, 1],
  [C + 640, -2 * C + 1100, 2], [C + 300, -2 * C + 700, 2], [C + 1000, -2 * C + 500, 2], [C + 420, -2 * C + 240, 1],
  [C + 640, -3 * C + 300, 3], [C + 300, -3 * C + 1000, 1], [C + 1000, -3 * C + 850, 1],
];

export class Ravens {
  readonly view = new Container();
  private readonly frames: Texture[][] = [];
  private readonly birds: Raven[] = [];

  constructor(private readonly world: World) {
    for (let d = 0; d < DIRS; d++) this.frames.push(Array.from({ length: FLAPS }, (_, f) => ravenFrame(d, f)));
    const C = world.size;
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // nad wysokimi szczytami (od 5 poziomów) krąży para kruków, odpowiednio wyżej
    const peaks = (world.info.peaks ?? []).filter((p) => p[2] >= 160).map(([u, v, h]): [number, number, number, number] => [u, v, 2, h - 100]);
    for (const [cu, cv, n, up = 0] of [...SPOTS(C), ...peaks] as [number, number, number, number?][]) {
      for (let i = 0; i < n; i++) {
        const sp = new Sprite(this.frames[0][0]);
        sp.anchor.set(0.5);
        this.view.addChild(sp);
        this.birds.push({
          sp, cu: cu + (rnd() - 0.5) * 80, cv: cv + (rnd() - 0.5) * 80, r: 90 + rnd() * 120, h: 140 + up + rnd() * 80,
          w: (rnd() < 0.5 ? -1 : 1) * (0.18 + rnd() * 0.14), ph: rnd() * Math.PI * 2, flapT: rnd() * 10, glide: rnd() * 4, seed: rnd(),
        });
      }
    }
    world.view.addChild(this.view);
  }

  update(t: number, dt: number) {
    const w = this.world, C = w.size;
    this.view.visible = !w.inInterior;
    if (!this.view.visible) return;
    if (this.view.parent !== w.view || w.view.children[w.view.children.length - 1] !== this.view) w.view.addChild(this.view);
    const ou = w.cx * C + C / 2, ov = w.cy * C + C / 2;
    for (const b of this.birds) {
      // tylko w pobliżu bieżącej komórki (oszczędność; i tak poza ekranem)
      const near = Math.abs(b.cu - ou) < 1.4 * C && Math.abs(b.cv - ov) < 1.4 * C;
      b.sp.visible = near;
      if (!near) continue;
      const a = b.ph + t * b.w;
      // okrąg lekko „oddycha” (elipsa zmienna w czasie) – loty nie wyglądają na mechaniczne
      const r = b.r * (1 + 0.18 * Math.sin(t * 0.13 + b.seed * 9));
      const gu = b.cu + Math.cos(a) * r, gv = b.cv + Math.sin(a) * r * 0.85;
      const h = b.h + 14 * Math.sin(t * 0.7 + b.seed * 5);
      const [x, y] = w.toScreenGlobalH(gu, gv, h);
      // kierunek lotu na ekranie: pochodna pozycji
      const da = a + 0.05 * Math.sign(b.w);
      const [x2, y2] = w.toScreenGlobalH(b.cu + Math.cos(da) * r, b.cv + Math.sin(da) * r * 0.85, h);
      const ang = Math.atan2((y2 - y) * 2, x2 - x);
      const d = ((Math.round((ang / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS;
      // machanie: seria 3–5 uderzeń, potem szybowanie 1,5–4 s
      b.glide -= dt;
      let f = 0;
      if (b.glide < 0) {
        b.flapT += dt * 9;
        f = [1, 2, 3, 2][Math.floor(b.flapT) % 4];
        if (b.glide < -1.6 - b.seed * 1.2) b.glide = 1.5 + 2.5 * ((b.seed * 7 + t) % 1);
      }
      b.sp.texture = this.frames[d][f];
      b.sp.position.set(Math.round(x), Math.round(y));
    }
  }
}
