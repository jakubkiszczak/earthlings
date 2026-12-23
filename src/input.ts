// Sterowanie: WSAD – ruch, LPM / PPM – akcje przypisane do przycisków myszy (przytrzymanie powtarza), klawisze tacy
// (1–0, Q, E, R, T, Z, C, lewy Ctrl, lewy Shift, Tab), Spacja – skok, F – interakcja, X – siad, G – wierzchowiec.
// Środkowy przycisk (kółko): samo kliknięcie – unik; wciśnięte kółko + ruch myszą w bok – obrót mapy o 90°.
import type { Application } from 'pixi.js';
import { keyOfCode, type BindKey } from './logic/actions';

/** przesunięcie myszy w bok (px ekranu) z wciśniętym kółkiem, po którym mapa się obraca */
const ROTATE_DRAG = 48;

export interface ControlHandlers {
  /** naciśnięcie przycisku z akcją (LPM, PPM albo klawisz tacy) */
  press(k: BindKey): void;
  jump(): void;
  interact(): void;
  sit(): void;
  mount(): void;
  dash(): void;
  rotate(dir: 1 | -1): void;
}

const typing = () => {
  const a = document.activeElement as HTMLElement | null;
  // okno gry karczemnej przejmuje klawiaturę i mysz
  return document.body.classList.contains('tsiege-on') || (!!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable));
};

export class Controls {
  private readonly keys = new Set<string>();
  /** pozycja kursora na ekranie (piksele canvasu) */
  x = 0;
  y = 0;
  lmb = false;
  rmb = false;
  private mid: { x: number; rotated: boolean } | null = null;

  constructor(app: Application, h: ControlHandlers) {
    const cv = app.canvas;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });   // bez autoprzewijania
    const stage = app.stage;
    stage.eventMode = 'static';
    stage.hitArea = app.screen;
    stage.cursor = 'crosshair';
    stage.on('pointerdown', (e) => {
      this.x = e.global.x; this.y = e.global.y;
      if (e.button === 0) { this.lmb = true; h.press('LMB'); }
      else if (e.button === 2) { this.rmb = true; h.press('RMB'); }
      else if (e.button === 1) this.mid = { x: e.global.x, rotated: false };
    });
    stage.on('globalpointermove', (e) => {
      this.x = e.global.x; this.y = e.global.y;
      const m = this.mid;
      if (m && !m.rotated && Math.abs(e.global.x - m.x) > ROTATE_DRAG) { m.rotated = true; h.rotate(e.global.x > m.x ? 1 : -1); }
    });
    const up = (e: { button: number }) => {
      if (e.button === 0) this.lmb = false;
      else if (e.button === 2) this.rmb = false;
      else if (e.button === 1) { if (this.mid && !this.mid.rotated) h.dash(); this.mid = null; }
    };
    stage.on('pointerup', up);
    stage.on('pointerupoutside', up);
    addEventListener('keydown', (e) => {
      if (typing()) return;
      const k = keyOfCode(e.code);
      if (k || e.code === 'Space' || e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (k) { h.press(k); return; }
      if (e.code === 'Space') h.jump();
      else if (e.code === 'KeyF') h.interact();
      else if (e.code === 'KeyX') h.sit();
      else if (e.code === 'KeyG') h.mount();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.lmb = this.rmb = false; this.mid = null; });
  }

  /** czy klawisz tacy / przycisk myszy jest wciśnięty (przytrzymanie powtarza akcję) */
  held(k: BindKey): boolean {
    if (k === 'LMB') return this.lmb;
    if (k === 'RMB') return this.rmb;
    return false;
  }

  /** kierunek ruchu na ekranie z WSAD (x w prawo, y w dół), nieznormalizowany; [0, 0] – stoi */
  moveScreen(): [number, number] {
    if (typing()) return [0, 0];
    const k = this.keys;
    return [(k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0)];
  }
}
