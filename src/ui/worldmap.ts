// Mapa świata (M): obraz z tools/map_image.py w bieżącym obrocie widoku, nazwy krain, ważne miejsca (podpowiedź po najechaniu)
// i pulsujący znacznik bohatera. We wnętrzach znacznik stoi przy drzwiach na świat.
import { assetUrl } from '../assets';
import { chipSeen, CHIP, seenAt, seenInCell, type Explored } from '../logic/explore';
import { ArtWindow, at, el, type ArtLayout } from './artwin';

interface Layout extends ArtLayout { map: number[] }
interface Meta { k: number; base: number; views: { size: [number, number]; origin: [number, number] }[] }
/** map.json: główny świat, `south` – Open Sea z pustynią (za mgłą), `tornemia` – plan stolicy */
interface Maps extends Meta { south?: Meta; tornemia?: Meta }
export type MapArea = 'map' | 'south' | 'tornemia';
export interface MapPlace { name: string; kind: 'town' | 'work' | 'danger'; g: [number, number] }
export interface MapState {
  /** mapa krainy, w której jest bohater */
  area?: MapArea;
  rot: number; hero: [number, number]; here: string;
  /** odkryte pola (src/logic/explore.ts) i cele zadań w toku – fioletowe kropki także w nieodkrytym terenie */
  explored: Explored; quests: { title: string; g: [number, number] }[];
  regions: { name: string; g: [number, number]; town?: boolean; cells: [number, number][] }[]; places: MapPlace[];
}

/** punkt świata → piksel mapy w widoku r (ten sam rzut co obraz: tools/map_image.py) */
export function mapPoint(m: Meta, r: number, u: number, v: number): [number, number] {
  const [p, q] = ([[u, v], [v, -u], [-u, -v], [-v, u]] as const)[((r % 4) + 4) % 4], [ox, oy] = m.views[((r % 4) + 4) % 4].origin;
  return [Math.floor((p - q) / m.k) + ox, Math.floor((p + q) / 2 / m.k) + oy];
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** nieodkryty teren: pusty pergamin z postrzępionym brzegiem (na płótnie wielkości obrazu mapy) */
function drawFog(cv: HTMLCanvasElement, m: Meta, r: number, seen: Explored) {
  const [w, h] = m.views[r].size, [ox, oy] = m.views[r].origin, g = cv.getContext('2d')!;
  cv.width = w; cv.height = h;
  const im = g.createImageData(w, h), D = im.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // odwrotność mapPoint (na poziomie gruntu)
    const a = (x - ox) * m.k, b = (y - oy) * 2 * m.k, p = (a + b) / 2, q = (b - a) / 2;
    const [u, v] = r === 0 ? [p, q] : r === 1 ? [-q, p] : r === 2 ? [-p, -q] : [q, -p];
    const fu = u / CHIP - 0.5, fv = v / CHIP - 0.5, i = Math.floor(fu), j = Math.floor(fv), s = fu - i, t = fv - j;
    const c = (di: number, dj: number) => (chipSeen(seen, i + di, j + dj) ? 1 : 0);
    const k = (c(0, 0) * (1 - s) + c(1, 0) * s) * (1 - t) + (c(0, 1) * (1 - s) + c(1, 1) * s) * t;
    if (k > 0.42 + (BAYER[(y & 3) * 4 + (x & 3)] / 16) * 0.16) continue;
    const n = ((x * 7 + y * 13) ^ (x * y)) & 7, e = k > 0.26 ? 34 : 0, o = (y * w + x) * 4;
    D[o] = 206 - e - n; D[o + 1] = 182 - e - n; D[o + 2] = 136 - e - n; D[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
}

export class WorldMapWindow extends ArtWindow<Layout> {
  private maps: Maps | null = null;
  /** mapa do pokazania (bez obrazu krainy – główna) */
  private get area(): MapArea { const a = this.state().area ?? 'map'; return a !== 'map' && this.maps?.[a] ? a : 'map'; }
  private get meta(): Meta | null { const a = this.area; return a === 'map' ? this.maps : this.maps![a]!; }
  private readonly img = el('img', 'wmimg');
  private readonly fog = el('canvas', 'wmimg');
  private readonly body = el('div');
  private readonly hero = el('div', 'wmhero');
  private t = 0;

  constructor(host: HTMLElement, private readonly state: () => MapState, private readonly tip: (n: HTMLElement, f: () => string) => void) {
    super(host, 'map', 'WORLD MAP');
  }

  protected async build(L: Layout) {
    this.maps = (await (await fetch(assetUrl('generated/map/map.json'))).json()) as Maps;
    this.img.alt = ''; this.img.draggable = false;
    const legend = at(el('div', 'it wmlegend', '<i class="you"></i>You<br><i></i>Town<br><i class="work"></i>Work and travel<br><i class="danger"></i>Danger<br><i class="quest"></i>Quest'), L.map[0] + 8, L.map[1] + 6);
    this.root.append(this.img, this.fog, legend, at(this.body, 0, 0), this.hero);
  }

  /** lewy górny róg obrazu mapy w oknie (środek panelu) */
  private off(): [number, number] {
    const [x, y, w, h] = this.L!.map, v = this.meta!.views[this.state().rot % 4];
    return [Math.round(x + (w - v.size[0]) / 2), Math.round(y + (h - v.size[1]) / 2)];
  }

  protected render() {
    if (!this.L || !this.meta) return;
    const s = this.state(), r = s.rot % 4, v = this.meta.views[r], [x0, y0] = this.off();
    const src = assetUrl(`generated/map/${this.area}_${r}.png`);
    if (!this.img.src.endsWith(src)) this.img.src = src;
    at(this.img, x0, y0, v.size[0], v.size[1]);
    at(this.fog, x0, y0, v.size[0], v.size[1]).style.position = 'absolute';
    const [mx, my, mw, mh] = this.L!.map;   // obraz i mgła nie wychodzą na ramę
    this.img.style.clipPath = this.fog.style.clipPath = `inset(${Math.max(0, my - y0)}px ${Math.max(0, x0 + v.size[0] - mx - mw)}px ${Math.max(0, y0 + v.size[1] - my - mh)}px ${Math.max(0, mx - x0)}px)`;
    drawFog(this.fog, this.meta, r, s.explored);
    this.body.replaceChildren();
    const put = (e: HTMLElement, g: [number, number], dy = 0) => {
      const [x, y] = mapPoint(this.meta!, r, g[0], g[1]);
      e.style.position = 'absolute';
      this.body.append(at(e, x0 + x, y0 + y + dy));
    };
    for (const p of s.places) {
      if (!seenAt(s.explored, p.g)) continue;
      const e = el('div', `wmpoi ${p.kind}`);
      e.dataset.name = p.name;
      this.tip(e, () => `<b>${p.name}</b>`);
      put(e, p.g);
    }
    for (const c of s.regions) if (c.cells.some(([cx, cy]) => seenInCell(s.explored, cx, cy) >= 12)) put(el('div', 'it wmname' + (c.town ? ' town' : ''), c.name), c.g, c.town ? -34 : 0);
    for (const q of s.quests) {
      const e = el('div', 'wmpoi quest');
      e.dataset.name = q.title;
      this.tip(e, () => `<b>${q.title}</b>`);
      put(e, q.g);
    }
    this.moveHero();
  }

  /** odkryto nowy teren albo zmienił się cel zadania – przerysowanie otwartej mapy */
  refresh() { if (this.open) this.render(); }

  private moveHero() {
    const s = this.state(), [x0, y0] = this.off(), [x, y] = mapPoint(this.meta!, s.rot, s.hero[0], s.hero[1]);
    at(this.hero, x0 + x, y0 + y);
  }

  /** co klatkę: znacznik bohatera (5 razy na sekundę) */
  update(dt: number) {
    if (!this.open || !this.L || !this.meta) return;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.2;
    this.moveHero();
  }
}
