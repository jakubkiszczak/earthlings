// Minigierka przy łowieniu i ścinaniu: nad postacią koło, po obwodzie kręci się znacznik; spacja, gdy znacznik jest
// na zielonym polu → czynność trwa o połowę krócej. Jedna próba; zielone pole tym węższe, im niższy poziom umiejętności
// (greenArc). Po `spins` obrotach bez naciśnięcia znika (bez przyspieszenia).
import { Graphics, type Container } from 'pixi.js';
import { BALANCE } from '../data/balance';
import { greenArc, inGreen } from '../logic/crafting';

const R = 13;

export class Minigame {
  active = false;
  private angle = 0;
  private center = 0;
  private arc = 30;
  private t = 0;
  private flash = 0;
  private hit = false;
  private readonly g = new Graphics();

  constructor(layer: Container) {
    this.g.zIndex = 1e9;
    this.g.visible = false;
    layer.addChild(this.g);
  }

  /** nowa próba: zielone pole w losowym miejscu (nie tuż przy starcie znacznika) */
  start(lvl: number) {
    this.active = true;
    this.arc = greenArc(lvl);
    this.center = 90 + Math.random() * 180;
    this.angle = 0; this.t = 0; this.flash = 0;
  }

  stop() { this.active = false; this.flash = 0; this.g.visible = false; }

  /** spacja: zwraca czy trafiono (null – minigierka nieaktywna) */
  press(): boolean | null {
    if (!this.active) return null;
    this.active = false;
    this.hit = inGreen(this.angle, this.center, this.arc);
    this.flash = 0.6;
    return this.hit;
  }

  /** ruch znacznika i rysunek nad postacią (x, y – punkt nad głową w warstwie świata); true – czas minął bez naciśnięcia */
  update(dt: number, x: number, y: number): boolean {
    const C = BALANCE.crafting;
    let expired = false;
    if (this.active) {
      this.t += dt;
      this.angle = (this.t / C.spin) * 360;
      if (this.t >= C.spin * C.spins) { this.active = false; expired = true; }
    } else if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);
    const g = this.g;
    g.visible = this.active || this.flash > 0;
    if (!g.visible) return expired;
    g.position.set(Math.round(x), Math.round(y));
    const rad = (d: number) => ((d - 90) * Math.PI) / 180;           // 0° = góra, zgodnie z ruchem wskazówek
    g.clear();
    g.circle(0, 0, R + 3).fill({ color: 0x0c0a10, alpha: 0.75 });
    g.circle(0, 0, R).stroke({ color: 0x5a4a3a, width: 3 });
    g.arc(0, 0, R, rad(this.center - this.arc / 2), rad(this.center + this.arc / 2)).stroke({ color: 0x5ad04a, width: 3 });
    const a = rad(this.angle % 360);
    const col = this.flash > 0 ? (this.hit ? 0x9af07a : 0xff6a5a) : 0xfff1c4;
    g.moveTo(Math.cos(a) * (R - 5), Math.sin(a) * (R - 5)).lineTo(Math.cos(a) * (R + 4), Math.sin(a) * (R + 4)).stroke({ color: col, width: 2 });
    g.circle(0, 0, 2).fill(0xfff1c4);
    if (this.flash > 0) g.circle(0, 0, R + 5).stroke({ color: col, width: 1, alpha: this.flash / 0.6 });
    return expired;
  }
}
