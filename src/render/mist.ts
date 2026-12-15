// Lekka mgła na północy (Spider Hollows, Shadow Pass – tam, gdzie noc: `nightAmount`): dwie warstwy chmur pixel art
// (`cloudTexture` z fog.ts) dryfujące w różnych kierunkach nad całym widocznym światem, mała przezroczystość.
// W kontenerze nocy (nad `World.view`) – filtr nocy przyciemnia i sinieje także mgłę. Skala tylko całkowita.
import { Container, TilingSprite } from 'pixi.js';
import { cloudTexture } from './fog';

/** przezroczystość warstw przy pełnej nocy */
const ALPHA = [0.2, 0.12];

export class Mist {
  readonly view = new Container();
  private readonly a: TilingSprite;
  private readonly b: TilingSprite;

  constructor() {
    const tex = cloudTexture();
    this.a = new TilingSprite({ texture: tex, width: 64, height: 64 });
    this.b = new TilingSprite({ texture: tex, width: 64, height: 64 });
    this.a.tileScale.set(2);
    this.b.tileScale.set(3);
    this.view.addChild(this.a, this.b);
    this.view.visible = false;
    this.view.eventMode = 'none';
  }

  /** k – siła (0..1); x, y, w, h – widoczny obszar w układzie świata; t – czas (s) */
  update(k: number, t: number, x: number, y: number, w: number, h: number) {
    this.view.visible = k > 0.01;
    if (!this.view.visible) return;
    const x0 = Math.floor(x) - 4, y0 = Math.floor(y) - 4, ww = Math.ceil(w) + 8, hh = Math.ceil(h) + 8;
    for (const [s, al, vx, vy] of [[this.a, ALPHA[0], 6, 1.5], [this.b, ALPHA[1], -4, 2.5]] as const) {
      s.position.set(x0, y0);
      s.width = ww; s.height = hh;
      s.alpha = al * k;
      // wzór chmur przypięty do świata (nie do ekranu) i powoli dryfuje
      s.tilePosition.set(Math.round(-x0 + t * vx), Math.round(-y0 + t * vy));
    }
  }
}
