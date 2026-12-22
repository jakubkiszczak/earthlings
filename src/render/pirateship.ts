// Statek piracki na morzu: trzy warstwy z paczki (kadłub, maszt z żaglem i banderą, burta bliższa kamerze), żeby pirat chodził
// po pokładzie między nimi. Arkusze: tools/pirateship_build.py → assets/art/mobs/pirate/. Zatapiany statek osiada pod linią wody.
import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { assetUrl } from '../assets';
import { artUrl } from '../ui/art';

interface ShipMeta { cell: [number, number]; anchor: [number, number]; frames: number; mast: number; deck: { dir: string; stern: [number, number]; bow: [number, number]; near: number; /** linia wody co 8 px */ water: number[] }[] }
let meta: ShipMeta | null = null, loading = false;
const base: Partial<Record<'hull' | 'mast' | 'front', Texture>> = {};
const orb: { fly: Texture[][]; hit: Texture[] } = { fly: [], hit: [] };
/** kolejność rzędów arkusza pocisku i kierunków statku */
const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];

async function tex(name: string): Promise<Texture> {
  const img = new Image();
  img.src = assetUrl(`art/mobs/pirate/${name}`);
  await img.decode();
  const t = Texture.from(img);
  t.source.scaleMode = 'nearest';
  return t;
}
const cut = (t: Texture, x: number, y: number, w: number, h: number) => new Texture({ source: t.source, frame: new Rectangle(x, y, w, h) });

/** grafiki wczytują się dopiero, gdy statek jest w pobliżu */
function load() {
  if (loading || !artUrl('mobs/pirate/ship.json')) return;
  loading = true;
  void (async () => {
    const m = (await (await fetch(assetUrl('art/mobs/pirate/ship.json'))).json()) as ShipMeta;
    const [h, s, f, fly, hit] = await Promise.all(['ship_hull.png', 'ship_mast.png', 'ship_front.png', 'orb_fly.png', 'orb_hit.png'].map(tex));
    base.hull = h; base.mast = s; base.front = f;
    orb.fly = DIRS.map((_, d) => [0, 1, 2, 3].map((k) => cut(fly, k * 32, d * 32, 32, 32)));
    orb.hit = [0, 1, 2, 3, 4].map((k) => cut(hit, k * 48, 0, 48, 48));
    meta = m;
  })().catch((e) => console.warn('Statek piracki: brak grafik', e));
}
/** klatka pocisku w locie (kierunek ekranowy) i wybuchu; null – jeszcze niewczytane */
export const orbFly = (dir: string, t: number): Texture | null => orb.fly[DIRS.indexOf(dir)]?.[Math.floor(t / 0.08) % 4] ?? null;
export const orbHit = (t: number): Texture | null => orb.hit[Math.floor(t / 0.07)] ?? null;

/** ile sekund statek tonie */
export const SINK_TIME = 4;

export class ShipView {
  private readonly hull = new Sprite();
  private readonly mast = new Sprite();
  private readonly front = new Sprite();
  private readonly cache = new Map<string, Texture>();
  private key = '';

  constructor(private readonly layer: Container) { layer.addChild(this.hull, this.mast, this.front); load(); }

  /** tonący statek: to, co osiadło poniżej linii wody kadłuba, znika pod taflą (maska każdej warstwy przesuwana w górę klatki) */
  private drown(down: number, water: number[]) {
    [this.hull, this.mast, this.front].forEach((s, n) => {
      let m = this.masks[n];
      if (!down) { if (m) { s.mask = null; m.destroy(); this.masks[n] = null; } return; }
      if (!m) {
        m = this.masks[n] = new Graphics();
        this.layer.addChild(m);
        m.moveTo(0, -400); water.forEach((y, i) => m!.lineTo(i * 8, y)); m.lineTo((water.length - 1) * 8, -400).closePath().fill(0xffffff);
        s.mask = m;
      }
      m.position.set(s.x, s.y - down);
    });
  }
  private readonly masks: (Graphics | null)[] = [null, null, null];

  hide() { for (const s of [this.hull, this.mast, this.front]) s.visible = false; }

  /** x, y – linia wody pod środkiem (ekran), sunk – czas tonięcia (s) albo null; zwraca przesunięcie pirata względem x, y i jego głębię */
  update(x: number, y: number, z: number, dir: string, along: number, t: number, tint: number, sunk: number | null): { dx: number; dy: number; z: number } {
    const i = Math.max(0, DIRS.indexOf(dir)), D = meta?.deck[i];
    if (!meta || !D) { this.hide(); return { dx: 0, dy: -24, z: z + 2 }; }
    const [w, h] = meta.cell, [ax, ay] = meta.anchor, k = Math.floor(t * 5) % meta.frames;
    const down = sunk == null ? 0 : Math.round(Math.min(1, sunk / SINK_TIME) ** 1.5 * 150), bob = sunk == null ? Math.round(Math.sin(t * 1.3)) : 0;
    const key = `${i},${k},${down}`;
    if (key !== this.key) {
      this.key = key;
      const get = (n: 'hull' | 'mast' | 'front', sy: number) => {
        const id = `${n}${i},${sy}`;
        let tx = this.cache.get(id);
        if (!tx) { tx = cut(base[n]!, i * w, sy, w, h); this.cache.set(id, tx); }
        return tx;
      };
      this.hull.texture = get('hull', 0); this.front.texture = get('front', 0); this.mast.texture = get('mast', k * h);
    }
    const alpha = sunk == null ? 1 : Math.max(0, Math.min(1, (SINK_TIME - sunk) / 0.8));
    for (const [s, dz] of [[this.hull, 0], [this.mast, 2], [this.front, 4]] as const) {
      s.visible = alpha > 0;
      s.alpha = alpha; s.tint = tint; s.zIndex = z + dz;
      s.position.set(Math.round(x) - ax, Math.round(y) - ay + down + bob);
    }
    this.drown(down, D.water);
    const dx = Math.round(D.stern[0] + (D.bow[0] - D.stern[0]) * along), dy = Math.round(D.stern[1] + (D.bow[1] - D.stern[1]) * along) + down + bob;
    // za masztem, gdy stoi po jego dalszej stronie
    const behind = D.near > 0 ? along < meta.mast : D.near < 0 ? along > meta.mast : false;
    return { dx, dy, z: z + (behind ? 1 : 3) };
  }

  /** czy punkt (px warstwy) trafia w kadłub albo żagiel – prostokątem mniejszym od klatki */
  hit(wx: number, wy: number): boolean {
    if (!this.hull.visible || !meta) return false;
    const x = wx - this.hull.x - meta.anchor[0], y = wy - this.hull.y - meta.anchor[1], D = meta.deck[Math.max(0, Number(this.key.split(',')[0]))];
    // odległość od osi pokładu
    const ex = D.bow[0] - D.stern[0], ey = D.bow[1] - D.stern[1], l2 = ex * ex + ey * ey || 1;
    const q = Math.max(-0.25, Math.min(1.35, ((x - D.stern[0]) * ex + (y - D.stern[1]) * ey) / l2));
    return Math.hypot(x - D.stern[0] - ex * q, (y - D.stern[1] - ey * q) * 1.2) < 34;
  }
}
