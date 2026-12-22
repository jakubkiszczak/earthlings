// Mapa świata (M): obraz z tools/map_image.py w bieżącym obrocie widoku, nazwy krain, ważne miejsca (podpowiedź po najechaniu)
// i pulsujący znacznik bohatera. We wnętrzach znacznik stoi przy drzwiach na świat.
import { assetUrl } from '../assets';
import { ArtWindow, at, el, type ArtLayout } from './artwin';

interface Layout extends ArtLayout { map: number[] }
interface Meta { k: number; base: number; views: { size: [number, number]; origin: [number, number] }[] }
/** map.json: główny świat i `south` – Open Sea z pustynią (za mgłą) */
interface Maps extends Meta { south?: Meta }
export interface MapPlace { name: string; kind: 'town' | 'work' | 'danger'; g: [number, number] }
export interface MapState {
  /** bohater jest za mgłą – mapa Open Sea i pustyni */
  south?: boolean;
  rot: number; hero: [number, number]; here: string;
  regions: { name: string; g: [number, number]; town?: boolean }[]; places: MapPlace[];
}

/** punkt świata → piksel mapy w widoku r (ten sam rzut co obraz: tools/map_image.py) */
export function mapPoint(m: Meta, r: number, u: number, v: number): [number, number] {
  const [p, q] = ([[u, v], [v, -u], [-u, -v], [-v, u]] as const)[((r % 4) + 4) % 4], [ox, oy] = m.views[((r % 4) + 4) % 4].origin;
  return [Math.floor((p - q) / m.k) + ox, Math.floor((p + q) / 2 / m.k) + oy];
}

export class WorldMapWindow extends ArtWindow<Layout> {
  private maps: Maps | null = null;
  private get meta(): Meta | null { return (this.state().south && this.maps?.south) || this.maps; }
  private readonly img = el('img', 'wmimg');
  private readonly body = el('div');
  private readonly hero = el('div', 'wmhero');
  private t = 0;

  constructor(host: HTMLElement, private readonly state: () => MapState, private readonly tip: (n: HTMLElement, f: () => string) => void) {
    super(host, 'map', 'WORLD MAP');
  }

  protected async build(L: Layout) {
    this.maps = (await (await fetch(assetUrl('generated/map/map.json'))).json()) as Maps;
    this.img.alt = ''; this.img.draggable = false;
    const legend = at(el('div', 'it wmlegend', '<i class="you"></i>You<br><i></i>Town<br><i class="work"></i>Work and travel<br><i class="danger"></i>Danger'), L.map[0] + 8, L.map[1] + 6);
    this.root.append(this.img, legend, at(this.body, 0, 0), this.hero);
  }

  /** lewy górny róg obrazu mapy w oknie (środek panelu) */
  private off(): [number, number] {
    const [x, y, w, h] = this.L!.map, v = this.meta!.views[this.state().rot % 4];
    return [Math.round(x + (w - v.size[0]) / 2), Math.round(y + (h - v.size[1]) / 2)];
  }

  protected render() {
    if (!this.L || !this.meta) return;
    const s = this.state(), r = s.rot % 4, v = this.meta.views[r], [x0, y0] = this.off();
    const src = assetUrl(`generated/map/${s.south && this.maps?.south ? 'south' : 'map'}_${r}.png`);
    if (!this.img.src.endsWith(src)) this.img.src = src;
    at(this.img, x0, y0, v.size[0], v.size[1]);
    this.body.replaceChildren();
    const put = (e: HTMLElement, g: [number, number], dy = 0) => {
      const [x, y] = mapPoint(this.meta!, r, g[0], g[1]);
      e.style.position = 'absolute';
      this.body.append(at(e, x0 + x, y0 + y + dy));
    };
    for (const p of s.places) {
      const e = el('div', `wmpoi ${p.kind}`);
      e.dataset.name = p.name;
      this.tip(e, () => `<b>${p.name}</b>`);
      put(e, p.g);
    }
    for (const c of s.regions) put(el('div', 'it wmname' + (c.town ? ' town' : ''), c.name), c.g, c.town ? -34 : 0);
    this.moveHero();
  }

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
