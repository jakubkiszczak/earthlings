// Obrót widoku co 90° (Q/E). Logika gry liczy w układzie świata (u, v); tylko rzut na ekran, kolejność rysowania
// i kierunek patrzenia postaci przechodzą przez obrót. Obraz każdej komórki jest wygenerowany z 4 stron (meta_rN.json).
export const VIEW = { r: 0, C: 1280 };

/** wektor świata → wektor w układzie widoku (p, q) */
export function rotVec(du: number, dv: number, r = VIEW.r): [number, number] {
  for (let i = 0; i < r; i++) [du, dv] = [dv, -du];
  return [du, dv];
}

/** wektor w układzie widoku → wektor świata */
export const unrotVec = (dp: number, dq: number, r = VIEW.r): [number, number] => rotVec(dp, dq, (4 - r) % 4);

/** lokalne (u, v) komórki o boku C → lokalne (p, q) obróconego obrazu tej komórki (zgodnie z generatorem) */
export function rotLocal(u: number, v: number, C: number, r = VIEW.r): [number, number] {
  switch (r) {
    case 1: return [v, C - 1 - u];
    case 2: return [C - 1 - u, C - 1 - v];
    case 3: return [C - 1 - v, u];
    default: return [u, v];
  }
}

/** indeks komórki (cx, cy) w siatce GRID×GRID → indeks w obróconym widoku */
export function rotCell(cx: number, cy: number, grid: number, r = VIEW.r): [number, number] {
  switch (r) {
    case 1: return [cy, grid - 1 - cx];
    case 2: return [grid - 1 - cx, grid - 1 - cy];
    case 3: return [grid - 1 - cy, cx];
    default: return [cx, cy];
  }
}

/** głębia (z) punktu lokalnego bieżącej komórki – do zIndex postaci i obiektów */
export const depthOf = (u: number, v: number): number => { const [p, q] = rotLocal(u, v, VIEW.C); return p + q; };

/** kierunek ekranowy (do wyboru klatki postaci) z wektora świata: [sdx, sdy] */
export function screenDir(du: number, dv: number): [number, number] {
  const [p, q] = rotVec(du, dv);
  return [p - q, (p + q) / 2];
}

/** kierunki arkusza postaci wg oktantu ekranu (0 = E, dalej zgodnie z ruchem wskazówek zegara) */
const DIR8 = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
/** kierunek ekranu → wektor widoku (p, q): SE = +p, SW = +q */
const DIR_PQ: Record<string, [number, number]> = { SE: [1, 0], S: [1, 1], SW: [0, 1], W: [-1, 1], NW: [-1, 0], N: [-1, -1], NE: [0, -1], E: [1, -1] };
/** kierunek ekranu → oktant świata 0–7 (0 = +u, 2 = +v), niezależny od obrotu widoku */
export function worldOct(dir: string, r = VIEW.r): number {
  const [p, q] = DIR_PQ[dir] ?? [1, 1], [du, dv] = unrotVec(p, q, r);
  return (Math.round(Math.atan2(dv, du) / (Math.PI / 4)) + 8) % 8;
}
/** oktant świata → kierunek ekranu w bieżącym widoku */
export function dirOfOct(f: number, r = VIEW.r): string {
  const a = f * Math.PI / 4, [p, q] = rotVec(Math.cos(a), Math.sin(a), r);
  return DIR8[(Math.round(Math.atan2((p + q) / 2, p - q) / (Math.PI / 4)) + 8) % 8];
}
