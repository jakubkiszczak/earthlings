import { baseId, isSoul, SOUL_BY_ID } from '../data/souls';
import { WOOD } from '../logic/crafting';
// Ikony 14×14 rysowane kodem (pixel art) dla umiejętności łowcy i strzał – jako data URL do <img>.
const S = 14;

function icon(draw: (px: (x: number, y: number, c: string) => void) => void): string {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const px = (x: number, y: number, col: string) => { if (x >= 0 && y >= 0 && x < S && y < S) { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); } };
  draw(px);
  // kontur
  const d = ctx.getImageData(0, 0, S, S), a = (x: number, y: number) => x >= 0 && y >= 0 && x < S && y < S && d.data[(y * S + x) * 4 + 3] > 0;
  ctx.fillStyle = '#140e12';
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) ctx.fillRect(x, y, 1, 1);
  return c.toDataURL();
}

/** strzała po skosie od (x, y) w górę-prawo, długość n */
function arrow(px: (x: number, y: number, c: string) => void, x: number, y: number, n: number) {
  for (let i = 0; i < n; i++) px(x + i, y - i, i < 2 ? '#e8e0d0' : '#a06a34');
  px(x + n, y - n, '#e8ecf0'); px(x + n - 1, y - n, '#a8b0bc'); px(x + n, y - n + 1, '#a8b0bc');
  px(x - 1, y, '#e04a3a'); px(x, y + 1, '#e04a3a'); px(x - 1, y + 1, '#f4f0e8');
}

export const ICONS = {
  double: icon((px) => { arrow(px, 2, 8, 8); arrow(px, 4, 11, 8); }),
  push: icon((px) => {
    arrow(px, 1, 12, 7);
    for (const [x, y] of [[10, 2], [11, 3], [12, 4], [9, 1], [12, 1], [13, 2]]) px(x, y, '#ffd84a');
    px(11, 1, '#fff6c0');
  }),
  // kula ognia lecąca w prawo-górę z warkoczem płomieni
  firebolt: icon((px) => {
    for (let i = 0; i < 7; i++) {
      const x = 2 + i, y = 11 - i, c = i < 2 ? '#a8301a' : i < 4 ? '#e8602a' : '#f8a040';
      px(x, y, c); px(x + 1, y, c); if (i > 2) px(x, y - 1, '#f8a040');
    }
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const d = x * x + y * y;
      if (d <= 9) px(10 + x, 4 + y, d <= 2 ? '#fff6c0' : d <= 5 ? '#ffd84a' : '#f88a2a');
    }
  }),
  // tarcza z run – błękitna bańka
  mshield: icon((px) => {
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
      const d = x * x + y * y;
      if (d <= 36 && d >= 22) px(7 + x, 7 + y, d >= 30 ? '#3a6ae8' : '#8ab8ff');
      else if (d < 22) px(7 + x, 7 + y, (x + y) % 3 === 0 ? '#5a8af0' : '#2a4aa8');
    }
    for (const [x, y] of [[7, 3], [6, 4], [8, 4], [7, 5], [7, 6], [7, 7], [5, 8], [9, 8], [7, 9], [7, 10]]) px(x, y, '#e8f4ff');
    px(4, 4, '#ffffff'); px(5, 3, '#ffffff');
  }),
  // laska z kulą (ikona broni czarodzieja)
  staff: icon((px) => {
    for (let i = 0; i < 10; i++) { px(2 + i, 12 - i, '#8a5626'); px(3 + i, 12 - i, '#5a3418'); }
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x * x + y * y <= 5) px(11 + x, 2 + y, x * x + y * y <= 1 ? '#e8f4ff' : '#5a8af0');
  }),
  arrows: icon((px) => { arrow(px, 2, 11, 9); arrow(px, 4, 12, 8); arrow(px, 1, 9, 8); }),
  get dash() { return ICON_DASH; },
};

/** łuk (ikona broni łowcy) i stos monet */
export const ICONS2 = {
  bow: icon((px) => {
    for (let y = 1; y <= 12; y++) {
      const t = (y - 6.5) / 5.5, x = Math.round(9 - (1 - t * t) * 5);
      px(x, y, Math.abs(t) > 0.8 ? '#6a4420' : '#a06a34'); px(x + 1, y, '#6a4420');
    }
    for (let y = 1; y <= 12; y++) px(10, y, '#e8e0d0');
    px(4, 6, '#3a2214'); px(4, 7, '#3a2214');
  }),
  gold: icon((px) => {
    const coin = (x: number, y: number) => { for (let i = 0; i < 4; i++) px(x + i, y, i === 0 ? '#fff0a0' : i === 3 ? '#a87820' : '#ecc460'); px(x + 1, y - 1, '#ffe080'); px(x + 2, y - 1, '#e8b840'); px(x + 1, y + 1, '#a87820'); px(x + 2, y + 1, '#8a6018'); };
    coin(3, 10); coin(7, 10); coin(5, 8); coin(4, 6); coin(8, 7);
  }),
};

/** ikona przedmiotu: z zestawu HUD (legacy) albo rysowana */
export function itemIcon(id: string, legacy: Record<string, string>): string {
  id = baseId(id);
  if (isSoul(id)) return soulIcon(id);
  if (id.startsWith('catapult')) return ICON_CATAPULT;
  if (id.startsWith('balloon')) return ICON_BALLOON;
  if (id === 'axe') return ICON_AXE;
  if (id === 'wood') return ICON_WOOD;
  if (id === 'lentil') return ICON_LENTIL;
  if (id in FOOD_ICONS) return FOOD_ICONS[id];
  if (id.startsWith('legs')) return LEGS_ICONS[Math.max(0, Math.min(2, Number(id.slice(4)) - 1))];
  if (id.startsWith('f_') || id.endsWith('wood') || id === 'ironwood' || id.startsWith('rod') || id.startsWith('axe')) return craftIcon(id);
  if (id.startsWith('bow') || id.startsWith('xbow')) return ICONS2.bow;
  if (id.startsWith('wand')) return ICONS.staff;
  if (id.startsWith('knuckle') || id.startsWith('hammer')) return ICON_MACE;
  if (id.startsWith('staff')) return ICONS.staff;
  if (id.startsWith('mace')) return ICON_MACE;
  if (id.startsWith('maxe')) return ICON_LABRYS;
  // strój minotaura: ikony zwykłych hełmów, zbroi, spodni, rękawic i butów
  if (/^m(helm|armor|legs|gloves|boots)\d$/.test(id)) return itemIcon(id.slice(1), legacy);
  const map: Record<string, string> = { sword: 'sword', shield: 'shield', helm: 'helm', armor: 'chest', boots: 'boots', ring: 'ring', gloves: 'gloves', amulet: 'amulet' };
  const k = Object.keys(map).find((p) => id.startsWith(p));
  return legacy[`icon_${map[k ?? 'sword']}`];
}

/** dusza potwora: świetlisty płomyk w kolorach potwora */
const soulCache = new Map<string, string>();
function soulIcon(id: string): string {
  let u = soulCache.get(id);
  if (u) return u;
  const [l, c, d] = SOUL_BY_ID[id].color;
  u = icon((px) => {
    // obrys płomyka: [y, od x, do x]
    for (const [y, a, b] of [[0, 8, 8], [1, 7, 8], [2, 6, 8], [3, 5, 8], [4, 4, 9], [5, 3, 10], [6, 3, 10], [7, 2, 11], [8, 2, 11], [9, 2, 11], [10, 3, 10], [11, 4, 9], [12, 5, 8]]) {
      for (let x = a; x <= b; x++) px(x, y, x === b || y >= 11 ? d : x === a ? l : c);
    }
    for (const [x, y] of [[5, 7], [6, 6], [6, 7], [7, 7], [5, 8], [6, 8]]) px(x, y, l);
    px(5, 9, d); px(8, 9, d);
    px(11, 3, c); px(3, 2, l); px(12, 5, d);
  });
  soulCache.set(id, u);
  return u;
}

/** maczuga uzdrowiciela: ukośny trzonek i żelazna głowica z piórami */
export const ICON_MACE = icon((px) => {
  for (let k = 0; k < 8; k++) { px(2 + k, 12 - k, '#9a6a36'); px(3 + k, 12 - k, '#5a3a1c'); }
  px(2, 12, '#4a2a1a'); px(3, 11, '#4a2a1a');
  for (let y = 1; y <= 6; y++) for (let x = 8; x <= 13; x++) {
    const d = (x - 10.5) ** 2 + (y - 3.5) ** 2;
    if (d <= 7) px(x, y, d < 1.5 ? '#e0e4ec' : x + y < 13 ? '#a8b0bc' : '#5a6270');
  }
  px(10, 0, '#a8b0bc'); px(14, 3, '#a8b0bc'); px(7, 4, '#a8b0bc'); px(11, 7, '#5a6270');
});

/** odskok: sylwetka z liniami ruchu */
export const ICON_DASH = icon((px) => {
  for (const [x, y] of [[8, 2], [9, 2], [8, 3], [9, 3]]) px(x, y, '#f0c49c');
  for (let y = 4; y <= 8; y++) { px(8, y, '#c8ccd6'); px(9, y, '#8a8e9a'); }
  px(7, 5, '#c8ccd6'); px(10, 6, '#8a8e9a'); px(6, 6, '#c8ccd6');
  px(7, 9, '#3e4460'); px(7, 10, '#3e4460'); px(10, 9, '#3e4460'); px(11, 10, '#3e4460');
  for (const [x, y] of [[1, 4], [2, 4], [3, 4], [0, 6], [1, 6], [2, 6], [3, 6], [4, 6], [1, 8], [2, 8], [3, 8]]) px(x, y, '#9ad0ff');
});

/** siedzenie: postać po turecku przy ognisku */
export const ICON_SIT = icon((px) => {
  for (const [x, y] of [[5, 2], [6, 2], [5, 3], [6, 3]]) px(x, y, '#f0c49c');
  for (let y = 4; y <= 7; y++) for (let x = 4; x <= 7; x++) px(x, y, x < 6 ? '#9a6236' : '#6e4224');
  for (let x = 2; x <= 9; x++) px(x, 8, x < 6 ? '#3e4460' : '#2a2e44');
  px(2, 9, '#8a5230'); px(9, 9, '#5a3218');
  // ognisko
  px(11, 9, '#6a4420'); px(12, 9, '#6a4420'); px(11, 8, '#ff8a2a'); px(12, 7, '#ffd84a'); px(11, 6, '#ffb030'); px(12, 8, '#ff5a2a');
});

/** kursory w stylu pixel art (data URL, 2× powiększone): ręka nad łupem */
function cursorImg(rows: string[], pal: Record<string, string>): string {
  const S2 = 2, h = rows.length, w = rows[0].length;
  const c = document.createElement('canvas');
  c.width = w * S2; c.height = h * S2;
  const ctx = c.getContext('2d')!;
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) { ctx.fillStyle = pal[ch]; ctx.fillRect(x * S2, y * S2, S2, S2); } }));
  return c.toDataURL();
}

export const CURSOR_GRAB = `url(${cursorImg([
  '...##.......',
  '..#ww#......',
  '..#ww#......',
  '..#ww###....',
  '..#ww#ww##..',
  '..#ww#ww#w#.',
  '###ww#ww#w#.',
  '#ww#wwwwww#.',
  '#wwwwwwwwww#',
  '.#wwwwwwwww#',
  '..#wwwwwww#.',
  '...#wwwww#..',
  '....#####...',
], { '#': '#1a1410', w: '#ffe9a0' })}) 7 2, pointer`;

/** magiczna księga Liwii (przedmiot z zadania) */
export const ICON_BOOK = icon((px) => {
  for (let y = 2; y < 12; y++) for (let x = 3; x < 11; x++) px(x, y, x === 3 ? '#4a2a78' : '#7a4ac8');
  for (let y = 3; y < 11; y++) px(10, y, '#efe6cf');
  for (let x = 4; x < 10; x++) { px(x, 2, '#9a6ae0'); px(x, 11, '#efe6cf'); }
  for (const [x, y] of [[6, 5], [7, 6], [6, 7], [5, 6], [6, 6]]) px(x, y, '#ffd84a');
  px(6, 4, '#fff6c0'); px(8, 8, '#c8f0ff');
});

/** siekiera: trzonek po skosie, stalowe ostrze */
export const ICON_AXE = icon((px) => {
  for (let i = 0; i < 10; i++) { px(2 + i, 12 - i, i % 3 ? '#8a5a2c' : '#a8743a'); px(3 + i, 12 - i, '#5c3a1c'); }
  const blade: [number, number, string][] = [];
  for (let y = 1; y <= 6; y++) for (let x = 8; x <= 12; x++) {
    const d = (x - 8) + Math.abs(y - 3.5) * 0.7;
    if (d < 4.6) blade.push([x, y, x >= 12 || d > 3.9 ? '#e8ecf0' : y < 3 ? '#b8c0cc' : '#8c96a4']);
  }
  for (const [x, y, c] of blade) px(x, y, c);
  px(9, 3, '#5a6270'); px(9, 4, '#5a6270');
});

/** drewno: dwa kloce z słojami */
export const ICON_WOOD = icon((px) => {
  const log = (x0: number, y0: number) => {
    for (let x = 0; x < 9; x++) for (let y = 0; y < 4; y++) px(x0 + x, y0 + y, y === 0 ? '#b07a40' : y === 3 ? '#5c3a1c' : x % 4 === 1 ? '#7a4e24' : '#94602e');
    for (let y = 0; y < 4; y++) { px(x0 + 9, y0 + y, '#e0c08a'); px(x0 + 10, y0 + y, y === 0 || y === 3 ? '#c8a06a' : '#e8cc98'); }
    px(x0 + 9, y0 + 1, '#b08050'); px(x0 + 10, y0 + 2, '#a87444');
  };
  log(1, 3); log(3, 8);
});

/** soczewica: kupka ziarenek w woreczku */
export const ICON_LENTIL = icon((px) => {
  for (let y = 6; y < 13; y++) for (let x = 2; x < 12; x++) {
    const dx = x - 6.5, dy = y - 9.5;
    if (dx * dx / 25 + dy * dy / 12 < 1) px(x, y, dy > 1.5 ? '#7a5a34' : '#9c7646');
  }
  for (let x = 4; x < 10; x++) px(x, 6, '#5c4024');
  const seeds: [number, number][] = [[4, 4], [6, 3], [8, 4], [5, 5], [7, 5], [9, 5], [6, 2], [3, 5], [10, 4]];
  for (const [x, y] of seeds) { px(x, y, '#d8a048'); }
  px(6, 2, '#f0c870'); px(8, 4, '#f0c870'); px(5, 5, '#b8802c');
});

/** wędka: ukośny kij z kołowrotkiem, żyłka i czerwony spławik */
export const ICON_ROD = icon((px) => {
  for (let k = 0; k < 11; k++) px(1 + k, 12 - k, k < 3 ? '#5a3a1c' : k < 7 ? '#8a5a2c' : '#b08050');
  px(3, 11, '#9aa0ac'); px(4, 11, '#6a707c');
  for (let y = 2; y < 10; y++) px(12, y, '#dcdcd4');
  px(12, 10, '#c82828'); px(11, 10, '#f05a50'); px(12, 11, '#f4f2ec');
});
/** ryba: srebrnoniebieska, ogon z prawej */
const ICON_FISH = icon((px) => {
  const rows = ['..ooooo...', '.ohhbbbo.oo', 'ohebbbbbboo', 'obbbbbbdoo.', '.obbbddo.oo', '..ooooo...'];
  const c: Record<string, string> = { o: '#284660', h: '#e2f0f6', b: '#5482a0', d: '#96c4d6', e: '#141414' };
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') px(1 + x, 4 + y, c[ch]); }));
});
/** jabłko: czerwone z ogonkiem i listkiem */
const ICON_APPLE = icon((px) => {
  for (let y = 4; y <= 12; y++) for (let x = 2; x <= 11; x++) {
    const d = ((x - 6.5) / 4.6) ** 2 + ((y - 8.3) / 4.2) ** 2;
    if (d <= 1 && !(y === 4 && Math.abs(x - 6.5) < 1)) px(x, y, d < 0.18 && x < 6 ? '#ffb0a0' : x + y < 13 ? '#e84a3a' : d > 0.65 ? '#8a1a1a' : '#c42a24');
  }
  px(7, 3, '#6a4020'); px(7, 2, '#6a4020'); px(8, 2, '#5ab040'); px(9, 1, '#5ab040'); px(9, 2, '#3a8a2a');
});
/** ziemniak: brązowa bulwa z oczkami */
const ICON_POTATO = icon((px) => {
  for (let y = 4; y <= 11; y++) for (let x = 1; x <= 12; x++) {
    const d = ((x - 6.5) / 5.6) ** 2 + ((y - 7.6) / 3.6) ** 2;
    if (d <= 1) px(x, y, x + y < 11 ? '#d8b070' : d > 0.6 ? '#8a6230' : '#b88a4c');
  }
  px(4, 7, '#6a4a22'); px(8, 6, '#6a4a22'); px(9, 9, '#6a4a22');
});
/** chleb: bochenek z nacięciami */
const ICON_BREAD = icon((px) => {
  for (let y = 4; y <= 11; y++) for (let x = 1; x <= 12; x++) {
    const d = ((x - 6.5) / 5.8) ** 2 + ((y - 8) / 4) ** 2;
    if (d <= 1 && y >= 5) px(x, y, y > 9 ? '#8a5420' : x + y < 12 ? '#e8b060' : '#c8863a');
  }
  for (const x of [4, 7, 10]) { px(x, 6, '#f4dca0'); px(x - 1, 7, '#f4dca0'); }
});
/** bukiet kwiatów */
const ICON_FLOWERS = icon((px) => {
  for (let y = 7; y <= 13; y++) { px(6, y, '#3a8a2a'); px(7, y, '#2a6a20'); }
  px(4, 9, '#3a8a2a'); px(9, 9, '#3a8a2a');
  const fl = (cx: number, cy: number, c: string) => { px(cx, cy - 1, c); px(cx - 1, cy, c); px(cx + 1, cy, c); px(cx, cy + 1, c); px(cx, cy, '#f8d848'); };
  fl(3, 4, '#e84a8a'); fl(7, 2, '#f0f0f8'); fl(10, 5, '#8a6ae8'); fl(6, 6, '#e8604a');
});
/** tytoń fajkowy: skórzany woreczek ściągnięty rzemieniem, wystający tytoń */
const ICON_TOBACCO = icon((px) => {
  for (let y = 5; y <= 12; y++) for (let x = 2; x <= 11; x++) {
    const d = ((x - 6.5) / 4.8) ** 2 + ((y - 8.8) / 3.8) ** 2;
    if (d <= 1) px(x, y, x + y < 12 ? '#c8945a' : d > 0.6 ? '#6a4220' : '#9a6a36');
  }
  for (let x = 4; x <= 9; x++) px(x, 5, '#5a3418');
  px(5, 3, '#7a5a2a'); px(6, 2, '#5a4220'); px(7, 3, '#8a6a32'); px(8, 2, '#6a4a22'); px(6, 4, '#7a5a2a'); px(7, 4, '#5a4220');
  px(10, 6, '#e8c860'); px(11, 7, '#e8c860');
});
/** pusta butelka: szkło z refleksem i korek */
const ICON_BOTTLE = icon((px) => {
  for (let y = 6; y <= 12; y++) for (let x = 4; x <= 9; x++) px(x, y, x === 4 ? '#a8d0d8' : x === 9 ? '#4a7a86' : '#78aab6');
  px(5, 7, '#e8f6f8'); px(5, 8, '#e8f6f8'); px(5, 9, '#c8e6ec');
  for (let y = 3; y <= 5; y++) { px(6, y, '#78aab6'); px(7, y, '#5a8e9a'); }
  px(6, 1, '#a0703a'); px(7, 1, '#7a4a20'); px(6, 2, '#a0703a'); px(7, 2, '#7a4a20');
  for (let x = 4; x <= 9; x++) px(x, 13, '#3a5a64');
});
/** czerwone jagody na gałązce z listkiem */
const ICON_BERRIES = icon((px) => {
  px(9, 1, '#5a3a22'); px(8, 2, '#5a3a22'); px(7, 3, '#5a3a22'); px(10, 2, '#4a8a3a'); px(11, 1, '#4a8a3a'); px(11, 2, '#3a6a2e');
  const b = (cx: number, cy: number) => { for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [-1, 1], [0, -1], [0, 2]]) px(cx + dx, cy + dy, '#b0202a'); px(cx - 1, cy, '#ff9a8a'); px(cx + 1, cy + 1, '#6a0e16'); };
  b(5, 6); b(9, 7); b(6, 10); b(10, 11);
});
/** fioletowy muchomor z białymi kropkami */
const ICON_TOADSTOOL = icon((px) => {
  for (let y = 2; y <= 7; y++) for (let x = 1; x <= 12; x++) {
    const d = ((x - 6.5) / 5.8) ** 2 + ((y - 7) / 5.2) ** 2;
    if (d <= 1 && y <= 7) px(x, y, y === 7 ? '#4a1c5c' : x + y < 9 ? '#d696e0' : x + y < 14 ? '#9440aa' : '#6e2a86');
  }
  for (const [x, y] of [[4, 4], [8, 3], [10, 5], [6, 6]]) px(x, y, '#f4eee0');
  for (let y = 8; y <= 12; y++) { px(5, y, '#ede4cc'); px(6, y, '#cfc2a6'); px(7, y, '#cfc2a6'); px(8, y, '#a8987e'); }
  for (let x = 4; x <= 9; x++) px(x, 13, '#a8987e');
});
/** mikstura uspokajająca: brzuchata butelka z fioletowym płynem i lakiem */
const ICON_DRAUGHT = icon((px) => {
  for (let y = 5; y <= 12; y++) for (let x = 2; x <= 11; x++) {
    const d = ((x - 6.5) / 4.8) ** 2 + ((y - 8.8) / 4) ** 2;
    if (d <= 1) px(x, y, y < 7 ? '#a8d0d8' : x + y < 13 ? '#c890f0' : d > 0.6 ? '#4a1c7a' : '#7a3ab8');
  }
  px(4, 8, '#f0e0ff'); px(4, 9, '#e0c8ff');
  for (let y = 2; y <= 4; y++) { px(6, y, '#a8d0d8'); px(7, y, '#78aab6'); }
  px(6, 1, '#c82828'); px(7, 1, '#8a1a1a'); px(5, 2, '#c82828'); px(8, 2, '#8a1a1a');
});
/** Super Potion: ozdobna fiolka – pół czerwona (zdrowie), pół niebieska (mana), złota szyjka */
const ICON_SUPER = icon((px) => {
  for (let y = 5; y <= 12; y++) for (let x = 2; x <= 11; x++) {
    const d = ((x - 6.5) / 4.8) ** 2 + ((y - 8.8) / 4) ** 2;
    if (d > 1) continue;
    const left = x + (y - 9) * 0.5 < 6.5;
    px(x, y, y < 7 ? '#e8e0c0' : left ? (d > 0.6 ? '#8a1626' : '#e0344a') : d > 0.6 ? '#1c3a8a' : '#3a7ae8');
  }
  px(4, 8, '#ffc0c8'); px(4, 9, '#ff8a98'); px(8, 8, '#a8d0ff');
  for (let y = 2; y <= 4; y++) { px(6, y, '#f0c850'); px(7, y, '#a87a1c'); }
  for (let x = 5; x <= 8; x++) px(x, 4, '#f0c850');
  px(6, 1, '#fff0b0'); px(7, 1, '#d8a838');
});
/** zwój powrotu do miasta: pergamin między wałkami, na nim wieża i niebieska runa */
const ICON_TOWN_SCROLL = icon((px) => {
  for (let y = 3; y <= 10; y++) for (let x = 3; x <= 10; x++) px(x, y, y === 3 ? '#f6ead0' : y === 10 ? '#b89a62' : '#e8d6a4');
  for (const y of [1, 2, 11, 12]) for (let x = 2; x <= 11; x++) px(x, y, y === 1 || y === 11 ? '#a8703c' : '#6a4224');
  for (const y of [1, 2, 11, 12]) { px(1, y, '#d8a838'); px(12, y, '#d8a838'); }
  for (let y = 6; y <= 9; y++) for (let x = 5; x <= 8; x++) px(x, y, '#3a6ae8');
  px(5, 5, '#3a6ae8'); px(8, 5, '#3a6ae8'); px(5, 6, '#9ad0ff'); px(6, 9, '#1c3a8a'); px(7, 9, '#1c3a8a'); px(7, 8, '#1c3a8a'); px(6, 8, '#1c3a8a');
});
/** Zwój Tornemii: szkarłatne wałki ze złotem, na pergaminie korona */
const ICON_TORNEMIA_SCROLL = icon((px) => {
  for (let y = 3; y <= 10; y++) for (let x = 3; x <= 10; x++) px(x, y, y === 3 ? '#f6ead0' : y === 10 ? '#b89a62' : '#e8d6a4');
  for (const y of [1, 2, 11, 12]) for (let x = 2; x <= 11; x++) px(x, y, y === 1 || y === 11 ? '#c83a40' : '#7a1c28');
  for (const y of [1, 2, 11, 12]) { px(1, y, '#ffde78'); px(12, y, '#d8a838'); }
  for (const x of [4, 6, 7, 9]) px(x, 5, '#ffde78');
  for (let x = 4; x <= 9; x++) { px(x, 6, x % 2 ? '#e2ac38' : '#ffde78'); px(x, 7, '#e2ac38'); px(x, 8, '#b47a1e'); }
  px(5, 7, '#d0344a'); px(8, 7, '#3a6ae8');
});
/** Flying Powder: lniany woreczek przewiązany sznurkiem, nad nim unosi się błękitny pył */
const ICON_POWDER = icon((px) => {
  for (let y = 7; y <= 13; y++) for (let x = 2; x <= 11; x++) {
    const d = ((x - 6.5) / 4.6) ** 2 + ((y - 10.2) / 3.6) ** 2;
    if (d <= 1) px(x, y, x + y < 14 ? '#f0dcb0' : d > 0.6 ? '#8a6a3c' : '#c8a870');
  }
  for (let x = 5; x <= 8; x++) { px(x, 6, '#a8443c'); px(x, 5, x < 7 ? '#f0dcb0' : '#b8945c'); }
  px(6, 10, '#3a8ae8'); px(7, 10, '#3a8ae8'); px(6, 11, '#1c4a9a'); px(7, 11, '#1c4a9a'); px(5, 10, '#9ad0ff');
  for (const [x, y, c] of [[6, 3, '#9ad0ff'], [8, 2, '#e8f8ff'], [4, 1, '#9ad0ff'], [10, 4, '#5aa8f0'], [3, 4, '#e8f8ff'], [7, 0, '#5aa8f0'], [11, 1, '#9ad0ff']] as const) px(x, y, c);
});
/** lutnia: gruszkowate pudło, otwór, gryf i główka z kołkami */
const ICON_LUTE = icon((px) => {
  for (let y = 6; y <= 13; y++) for (let x = 0; x <= 8; x++) {
    const d = ((x - 4) / 4.2) ** 2 + ((y - 9.8) / 3.6) ** 2;
    if (d <= 1) px(x, y, x + y < 10 ? '#e8a858' : d > 0.6 ? '#7a4418' : '#c0782e');
  }
  px(4, 9, '#2a1a0c'); px(5, 9, '#2a1a0c'); px(4, 10, '#2a1a0c'); px(5, 10, '#3a2210');
  for (let k = 0; k < 6; k++) { px(6 + k, 6 - k, '#5a3418'); px(7 + k, 6 - k, '#8a5626'); }
  px(12, 0, '#3a2414'); px(13, 1, '#3a2414'); px(11, 0, '#e8c860'); px(13, 2, '#e8c860');
  for (let k = 0; k < 4; k++) px(3 + k, 12 - k, '#f0e6d0');
});
/** ruda żelaza: rdzawe bryły; sztabka: jasny wierzch, ciemny bok; gwoździe */
const ICON_IRON_ORE = icon((px) => {
  for (const [cx, cy, r] of [[5, 9, 3.6], [9, 7, 3.2], [9, 11, 2.4]]) for (let y = 1; y <= 13; y++) for (let x = 1; x <= 12; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d <= r) px(x, y, (x * 3 + y * 5) % 7 === 0 ? '#e08a4a' : x - cx + y - cy < -1 ? '#b0a8a4' : d > r - 1 ? '#4a4248' : '#7a7074');
  }
});
const ICON_IRON_BAR = icon((px) => {
  for (let y = 5; y <= 10; y++) for (let x = 1; x <= 12; x++) {
    if (y <= 7 && x >= 4 - (y - 5) && x <= 12 - (y - 5)) px(x, y, y === 5 ? '#f0f4f8' : '#b8c0cc');
    else if (y > 7 && x >= 2 && x <= 10) px(x, y, y === 10 ? '#5a6270' : '#8a929e');
    else if (y > 5 && x > 10 && x + y <= 19) px(x, y, '#4a525e');
  }
});
const ICON_NAILS = icon((px) => {
  for (const [x0, y0] of [[3, 2], [6, 4], [9, 3]]) {
    for (let x = -1; x <= 1; x++) px(x0 + x, y0, '#d8dee8');
    for (let y = 1; y <= 7; y++) px(x0, y0 + y, y < 5 ? '#a8b0bc' : '#6a7280');
  }
});
/** smoła: wiaderko z czarną, błyszczącą smołą */
const ICON_TAR = icon((px) => {
  for (let y = 5; y <= 12; y++) for (let x = 2 + (y > 9 ? 1 : 0); x <= 11 - (y > 9 ? 1 : 0); x++) px(x, y, y === 7 || y === 11 ? '#5a6270' : x < 5 ? '#b07a42' : x < 9 ? '#8a5626' : '#5a3418');
  for (let x = 2; x <= 11; x++) { px(x, 4, '#1c1820'); px(x, 5, x === 4 || x === 5 ? '#8a86a0' : '#2c2632'); }
  px(4, 6, '#1c1820'); px(4, 7, '#1c1820'); px(4, 8, '#2c2632'); px(8, 6, '#1c1820');
});
/** zwój liny */
const ICON_ROPE = icon((px) => {
  for (let y = 1; y <= 12; y++) for (let x = 1; x <= 12; x++) {
    const d = Math.hypot(x - 6.5, (y - 6.5) * 1.15);
    if (d <= 5.8 && d >= 2) px(x, y, (x + y) % 3 === 0 ? '#8a6432' : d > 4.6 || d < 2.8 ? '#b8894a' : '#e0b870');
  }
  px(11, 12, '#e0b870'); px(12, 13, '#b8894a'); px(10, 11, '#b8894a');
});
/** rulon płótna przewiązany sznurkiem */
const ICON_CANVAS = icon((px) => {
  for (let k = 0; k <= 8; k++) for (let w = 0; w < 5; w++) px(1 + k + (w >> 1), 8 - (k >> 1) + w, w === 0 ? '#fbf4de' : w < 3 ? '#e4d8b8' : '#b0a27e');
  for (const [x, y] of [[10, 6], [11, 6], [10, 7], [11, 8], [12, 7], [11, 5]]) px(x, y, '#cbbd98');
  px(11, 7, '#7a6c50');
  for (let w = 0; w < 5; w++) px(5 + (w >> 1), 6 + w, '#8a5626');
});
/** pęk wikliny */
const ICON_WICKER = icon((px) => {
  for (let k = 0; k < 6; k++) for (let y = 1; y <= 13; y++) {
    const t = (y - 8) / 6, x = Math.round(6.5 + (k - 2.5) * (0.7 + Math.abs(t) * 1.1));
    px(x, y, k % 3 === 0 ? '#7a8a3a' : k % 3 === 1 ? '#c89a52' : '#9a6a30');
  }
  for (let x = 4; x <= 9; x++) { px(x, 8, '#e0c080'); px(x, 9, '#8a6432'); }
});
/** dzbanek oleju: gliniany, z korkiem i złotą kroplą */
const ICON_OIL = icon((px) => {
  for (let y = 5; y <= 13; y++) for (let x = 1; x <= 10; x++) {
    const d = ((x - 5.5) / 4.6) ** 2 + ((y - 9) / 4.4) ** 2;
    if (d <= 1) px(x, y, x + y < 12 ? '#d88a58' : d > 0.6 ? '#7a3a22' : '#b0603a');
  }
  for (let x = 4; x <= 7; x++) { px(x, 4, '#b0603a'); px(x, 3, '#d88a58'); }
  px(5, 2, '#c8a060'); px(6, 2, '#8a6432');
  px(11, 8, '#ffe07a'); px(11, 9, '#f0b030'); px(12, 10, '#c88420'); px(11, 10, '#ffd25a'); px(11, 11, '#c88420');
});
/** kufel ale: drewniany, z żelazną obręczą i pianą */
const ICON_ALE = icon((px) => {
  for (let y = 5; y <= 12; y++) for (let x = 2; x <= 8; x++) px(x, y, y === 7 || y === 11 ? '#8a8f98' : x === 2 ? '#c88a4a' : x === 8 ? '#6a3e1c' : x % 2 ? '#9a622e' : '#a87038');
  for (let x = 2; x <= 8; x++) { px(x, 4, x < 6 ? '#fffaf0' : '#e4d8bc'); px(x, 13, '#3a2010'); }
  for (const [x, y] of [[3, 3], [4, 3], [6, 3], [7, 3], [4, 2], [3, 5], [6, 5]]) px(x, y, '#fff6e0');
  for (const [x, y] of [[9, 6], [10, 6], [11, 7], [11, 8], [11, 9], [10, 10], [9, 10]]) px(x, y, '#8a5628');
});
/** jad skorpiona: mała fiolka z zielonym płynem, korek i znak żądła */
const ICON_VENOM = icon((px) => {
  const L = '#d8f0e4', D = '#5a7a70', O = '#1c2a24';
  for (let x = 5; x <= 8; x++) { px(x, 1, '#c89a5a'); px(x, 2, '#8a6030'); }
  for (let y = 3; y <= 5; y++) { px(5, y, L); px(6, y, '#a8d0c0'); px(7, y, '#8ab8a8'); px(8, y, D); }
  for (let y = 6; y <= 12; y++) for (let x = 3; x <= 10; x++) {
    if ((y === 6 || y === 12) && (x === 3 || x === 10)) continue;
    px(x, y, x === 3 ? L : x === 10 ? D : y < 8 ? '#b4dccc' : x < 6 ? '#9be04a' : x < 9 ? '#6cb82c' : '#468a1c');
  }
  for (const [x, y] of [[4, 7], [4, 8], [5, 9]]) px(x, y, '#f0ffe0');
  for (const [x, y] of [[7, 11], [8, 10], [8, 9], [7, 8], [6, 9]]) px(x, y, '#24480c');
  for (let x = 4; x <= 9; x++) px(x, 13, O);
});
const FOOD_ICONS: Record<string, string> = { rod: ICON_ROD, fish: ICON_FISH, apple: ICON_APPLE, potato: ICON_POTATO, bread: ICON_BREAD, flowers: ICON_FLOWERS,
  tobacco: ICON_TOBACCO, bottle: ICON_BOTTLE, berries: ICON_BERRIES, toadstool: ICON_TOADSTOOL, calm_draught: ICON_DRAUGHT, super_potion: ICON_SUPER, town_scroll: ICON_TOWN_SCROLL, tornemia_scroll: ICON_TORNEMIA_SCROLL, flying_powder: ICON_POWDER, lute: ICON_LUTE,
  iron_ore: ICON_IRON_ORE, iron_bar: ICON_IRON_BAR, nails: ICON_NAILS, tar: ICON_TAR, rope: ICON_ROPE, canvas: ICON_CANVAS, wicker: ICON_WICKER, oil: ICON_OIL, ale: ICON_ALE, scorpion_venom: ICON_VENOM };

// drewno: ten sam rysunek w kolorach rodzaju; ryby – osobna ikona dla każdego gatunku (fishIcon)
const craftCache = new Map<string, string>();
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
function craftIcon(id: string): string {
  let u = craftCache.get(id);
  if (u) return u;
  if (id.startsWith('rod') || id.startsWith('axe')) u = id.startsWith('rod') ? ICON_ROD : ICON_AXE;
  else if (id.startsWith('f_')) u = fishIcon(id);
  else {
    const lvl = WOOD_LEVEL(id), c = ['#94602e', '#7a5a34', '#c8a878', '#b06a3a', '#a07a4a', '#5a5a60', '#2a2028', '#c8ccd4', '#a03a2a', '#d8b860'][lvl - 1];
    u = icon((px) => {
      const log = (x0: number, y0: number) => {
        for (let x = 0; x < 9; x++) for (let y = 0; y < 4; y++) px(x0 + x, y0 + y, y === 0 ? shade(c, 1.25) : y === 3 ? shade(c, 0.6) : x % 4 === 1 ? shade(c, 0.82) : c);
        for (let y = 0; y < 4; y++) { px(x0 + 9, y0 + y, shade(c, 1.6)); px(x0 + 10, y0 + y, shade(c, 1.45)); }
      };
      log(1, 3); log(3, 8);
    });
  }
  craftCache.set(id, u);
  return u;
}
const WOOD_LEVEL = (id: string) => WOOD.find((w) => w.id === id)?.lvl ?? 1;

/** spodnie (skórzane, kolcze, płytowe) */
const legsIcon = (c: string, d: string, l: string) => icon((px) => {
  for (let x = 3; x <= 10; x++) { px(x, 1, d); px(x, 2, c); }
  for (let y = 3; y <= 12; y++) for (const [a, b] of [[3, 6], [7, 10]]) for (let x = a; x <= b; x++) px(x, y, x === a ? l : x === b ? d : c);
  px(6, 3, c); px(7, 3, c);
});
const LEGS_ICONS = [legsIcon('#7a4a24', '#4a2a14', '#9a6434'), legsIcon('#70788a', '#4a505c', '#a8b0c0'), legsIcon('#9aa4ba', '#5a6478', '#e4eaf4')];

// ------------------------------------------------------------------ ikony ryb: osobna dla każdego gatunku
type FishLook = { back: string; belly: string; fin?: string; len: number; h: number; pat?: 'spots' | 'bars' | 'stripes' | 'scales' | 'redspots';
  extra?: ('whiskers' | 'snout' | 'bill' | 'sail' | 'dorsal' | 'shark' | 'flat' | 'finlets' | 'hump')[] };
const FISH_LOOK: Record<string, FishLook> = {
  f_bleak: { back: '#7a9ab0', belly: '#e8f0f4', len: 11, h: 3 },
  f_roach: { back: '#5a7a8a', belly: '#dfe8ec', fin: '#d84a3a', len: 10, h: 4 },
  f_pumpkinseed: { back: '#3a7a5a', belly: '#f0a040', fin: '#2a5a8a', len: 8, h: 6, pat: 'spots' },
  f_rudd: { back: '#8a7a30', belly: '#e8d080', fin: '#e03a2a', len: 10, h: 5 },
  f_perch: { back: '#5a7a28', belly: '#e0d070', fin: '#e8702a', len: 10, h: 5, pat: 'bars', extra: ['dorsal'] },
  f_prussian_carp: { back: '#8a9a96', belly: '#dde4e0', len: 9, h: 6 },
  f_bream: { back: '#6a5a30', belly: '#c8b070', len: 10, h: 7, extra: ['hump'] },
  f_white_bream: { back: '#8a9aa8', belly: '#eef2f4', fin: '#c87a7a', len: 10, h: 6, extra: ['hump'] },
  f_bullhead: { back: '#2a2620', belly: '#7a6a48', len: 10, h: 4, extra: ['whiskers'] },
  f_pike: { back: '#3a5a2a', belly: '#c8d8a0', len: 12, h: 3, pat: 'spots', extra: ['snout'] },
  f_mackerel: { back: '#1a6a7a', belly: '#e0ecf0', len: 11, h: 4, pat: 'stripes', extra: ['finlets'] },
  f_tilapia: { back: '#5a6a7a', belly: '#d8c8c8', fin: '#c86a6a', len: 9, h: 6, pat: 'bars', extra: ['dorsal'] },
  f_tench: { back: '#3a5a1a', belly: '#a8b060', len: 10, h: 5 },
  f_chub: { back: '#4a5a5a', belly: '#d8dcd0', fin: '#d88a4a', len: 11, h: 5, pat: 'scales' },
  f_ide: { back: '#7a7a4a', belly: '#ece4b8', fin: '#f08a3a', len: 10, h: 5 },
  f_zander: { back: '#5a6a6a', belly: '#d8e0d8', len: 12, h: 4, pat: 'bars', extra: ['dorsal'] },
  f_asp: { back: '#3a5a7a', belly: '#e4eef4', len: 12, h: 4 },
  f_barbel: { back: '#7a6a3a', belly: '#d8c8a0', fin: '#c8783a', len: 12, h: 4, extra: ['whiskers'] },
  f_carp: { back: '#9a6a20', belly: '#e8c870', len: 11, h: 6, pat: 'scales', extra: ['hump', 'whiskers'] },
  f_trout: { back: '#5a6a3a', belly: '#f0e4c8', len: 11, h: 4, pat: 'redspots' },
  f_grayling: { back: '#5a6a7a', belly: '#d8e0e8', fin: '#8a4ab0', len: 11, h: 4, extra: ['sail'] },
  f_wels: { back: '#2a2a26', belly: '#8a8a6a', len: 13, h: 4, extra: ['whiskers'] },
  f_salmon: { back: '#4a6a7a', belly: '#f4dcd4', len: 12, h: 5, pat: 'spots' },
  f_huchen: { back: '#8a4a30', belly: '#e8c4a4', len: 13, h: 4, pat: 'spots' },
  f_tarpon: { back: '#4a5a6a', belly: '#f2f6f8', len: 12, h: 5, pat: 'scales' },
  f_halibut: { back: '#5a4a2a', belly: '#c8b48a', len: 10, h: 7, pat: 'spots', extra: ['flat'] },
  f_sailfish: { back: '#1a3a8a', belly: '#c8d8f0', fin: '#2a5ab0', len: 12, h: 4, pat: 'bars', extra: ['bill', 'sail'] },
  f_marlin: { back: '#14306a', belly: '#c0d0e8', len: 12, h: 5, pat: 'bars', extra: ['bill'] },
  f_giant_tuna: { back: '#14245a', belly: '#d8e0e8', fin: '#f0c830', len: 12, h: 6, extra: ['finlets'] },
  f_shark: { back: '#5a6a78', belly: '#e4e8ec', len: 13, h: 5, extra: ['shark'] },
};
function fishIcon(id: string): string {
  const L = FISH_LOOK[id] ?? { back: '#5482a0', belly: '#d8e8f0', len: 10, h: 4 };
  const ex = new Set(L.extra ?? []);
  return icon((px) => {
    const x0 = Math.max(0, 12 - L.len), x1 = 11, cy = 7, hy = L.h / 2;
    const fin = L.fin ?? shade(L.back, 1.15);
    // tułów: elipsa, grzbiet ciemniejszy, brzuch jasny
    const cx = (x0 + x1) / 2, rx = (x1 - x0) / 2;
    for (let y = 0; y < 14; y++) for (let x = x0; x <= x1; x++) {
      let ry = hy;
      if (ex.has('hump') && x < cx + 1) ry += 0.8;
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d > 1) continue;
      px(x, y, y < cy - 0.3 ? L.back : y > cy + 0.5 ? L.belly : shade(L.back, 1.35));
    }
    if (ex.has('flat')) for (let x = x0 + 1; x < x1; x++) { px(x, Math.round(cy - hy), shade(L.back, 0.8)); px(x, Math.round(cy + hy), shade(L.back, 0.8)); }
    // wzór
    for (let x = x0 + 1; x < x1; x++) {
      const top = Math.round(cy - hy + 1);
      if (L.pat === 'bars' && (x - x0) % 3 === 1) for (let y = top; y < cy + 1; y++) px(x, y, shade(L.back, 0.55));
      if (L.pat === 'stripes' && (x - x0) % 2 === 0) px(x, top + ((x >> 1) % 2), shade(L.back, 0.4));
      if (L.pat === 'spots' && (x * 5) % 3 === 0) px(x, cy - 1 + (x % 2), shade(L.belly, 0.85));
      if (L.pat === 'redspots' && x % 3 === 0) px(x, cy - (x % 2), '#d83a2a');
      if (L.pat === 'scales' && x % 2 === 0) { px(x, cy - 1, shade(L.back, 0.7)); px(x + 1, cy, shade(L.back, 1.25)); }
    }
    // ogon (rozwidlony) po prawej
    const tl = ex.has('shark') ? 3 : 2;
    for (let k = 1; k <= tl; k++) { px(x1 + k, cy - k, fin); px(x1 + k, cy + k - (ex.has('shark') ? 1 : 0), fin); }
    px(x1 + 1, cy, fin);
    // płetwy: grzbietowa, brzuszna
    if (ex.has('shark')) { for (let k = 0; k < 3; k++) for (let j = 0; j <= k; j++) px(Math.round(cx) - 1 + j, Math.round(cy - hy) - 3 + k, L.back); }
    else if (ex.has('sail')) { for (let x = Math.round(cx) - 3; x <= Math.round(cx) + 2; x++) for (let y = Math.round(cy - hy) - 3; y < Math.round(cy - hy); y++) if ((x + y) % 3) px(x, y, fin); }
    else if (ex.has('dorsal')) { for (let x = Math.round(cx) - 2; x <= Math.round(cx) + 1; x += 1) px(x, Math.round(cy - hy) - (x % 2 ? 2 : 1), fin); }
    else px(Math.round(cx), Math.round(cy - hy) - 1, fin);
    px(Math.round(cx) + 1, Math.round(cy + hy) + 1, fin);
    if (ex.has('finlets')) for (let x = Math.round(cx) + 2; x < x1; x += 2) { px(x, Math.round(cy - hy), fin); px(x, Math.round(cy + hy), fin); }
    // pysk: oko, wąsy, dziób / miecz
    const eyeX = x0 + (ex.has('flat') ? 2 : 1);
    px(eyeX, cy - 1, '#141414');
    if (ex.has('flat')) px(eyeX + 1, cy - 2, '#141414');
    if (ex.has('whiskers')) { px(x0 - 1, cy + 1, shade(L.back, 0.6)); px(x0 - 2, cy + 2, shade(L.back, 0.6)); px(x0, cy + 2, shade(L.back, 0.6)); }
    if (ex.has('snout')) px(x0 - 1, cy, L.back);
    if (ex.has('bill')) for (let k = 1; k <= 3; k++) px(x0 - k, cy - 1, shade(L.back, 0.7));
  });
}

/** topór minotaura (labrys): trzonek pionowo, dwa ostrza po bokach */
export const ICON_LABRYS = icon((px) => {
  for (let y = 1; y <= 13; y++) px(7, y, y % 4 === 1 ? '#a8743a' : '#8a5a2c');
  px(7, 0, '#e8ecf0');
  for (let y = 2; y <= 7; y++) {
    const w = 4 - Math.abs(y - 4.5) * 0.9;
    for (let k = 1; k <= Math.round(w); k++) {
      const c = k === Math.round(w) ? '#e8ecf0' : y < 4 ? '#b8c0cc' : '#8c96a4';
      px(7 - k, y, c); px(7 + k, y, c);
    }
  }
});

/** Rotatoro: topór w wirze (łuki obrotu wokół) */
export const ICON_ROTATORO = icon((px) => {
  for (let a = 0; a < 26; a++) {
    const t = (a / 26) * Math.PI * 2, r = 5.6;
    if (a % 13 > 9) continue;
    px(Math.round(7 + Math.cos(t) * r), Math.round(7 + Math.sin(t) * r * 0.8), a % 13 < 4 ? '#fff1c4' : '#d8b878');
  }
  for (let k = 0; k < 6; k++) { px(4 + k, 9 - k, '#8a5a2c'); }
  for (const [x, y] of [[8, 2], [9, 2], [10, 3], [9, 3], [10, 4], [11, 4], [7, 3], [8, 3]]) px(x, y, y < 3 ? '#e8ecf0' : '#a8b0bc');
});

/** szarża minotaura: rogi i pęd (smugi) */
export const ICON_HORSE = icon((px) => {
  // głowa konia w profilu: szyja z grzywą, uszy, ogłowie
  const R: [number, number, number][] = [[1, 6, 7], [2, 5, 8], [3, 4, 9], [4, 4, 11], [5, 4, 12], [6, 3, 13], [7, 3, 13], [8, 3, 8], [9, 3, 8], [10, 2, 9], [11, 2, 9], [12, 2, 10]];
  for (const [y, a, b] of R) for (let x = a; x <= b; x++) px(x, y, x <= a + 1 ? '#3a2620' : y >= 7 && x > 8 ? '#7a482c' : x > b - 2 && y < 7 ? '#c08a5c' : '#9e6038');
  px(6, 0, '#9e6038'); px(8, 1, '#9e6038'); px(8, 4, '#140c0a'); px(12, 6, '#4a2c20');
  for (const [x, y] of [[10, 4], [10, 5], [10, 6], [10, 7], [9, 5], [7, 6], [8, 6]]) px(x, y, '#e0b04a');
});

export const ICON_CHARGE = icon((px) => {
  for (let y = 5; y <= 10; y++) for (let x = 5; x <= 10; x++) if ((x - 7.5) ** 2 + (y - 7.8) ** 2 < 7.5) px(x, y, y > 8 ? '#7a4a2e' : '#986040');
  for (const [x, y] of [[4, 5], [3, 4], [3, 3], [4, 2], [11, 5], [12, 4], [12, 3], [11, 2]]) px(x, y, y < 3 ? '#8a7a68' : '#f2eadc');
  px(6, 7, '#e83a2a'); px(9, 7, '#e83a2a');
  for (const y of [6, 8, 10]) { px(0, y, '#c8f0ff'); px(1, y, '#c8f0ff'); px(2, y + 1, '#a0d0e8'); }
});

/** tupnięcie: stopa w bucie, pęknięcia i kurz */
export const ICON_STOMP = icon((px) => {
  for (let y = 0; y <= 6; y++) for (let x = 5; x <= 8; x++) px(x, y, y > 4 ? '#5a3a24' : x === 5 ? '#c08a5c' : x === 8 ? '#7a482c' : '#9e6038');
  for (let y = 7; y <= 9; y++) for (let x = 4; x <= 10 - (y === 7 ? 1 : 0); x++) px(x, y, y === 9 ? '#2c1c14' : x < 6 ? '#8a5a30' : '#6a4420');
  for (const [x, y] of [[1, 10], [2, 11], [3, 10], [4, 11], [5, 12], [7, 11], [8, 12], [9, 11], [11, 10], [12, 11], [13, 10]]) px(x, y, '#e8d0a0');
  for (const [x, y] of [[1, 7], [0, 8], [2, 8], [12, 7], [13, 8], [12, 5], [1, 5]]) px(x, y, '#c8a878');
});

/** katapulta: rama na dwóch kołach, ramię z łyżką i kamieniem */
export const ICON_CATAPULT = icon((px) => {
  for (let x = 1; x <= 12; x++) { px(x, 9, '#a06a34'); px(x, 10, '#6a4420'); }
  for (const cx of [3, 10]) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x * x + y * y <= 5) px(cx + x, 11 + y, x * x + y * y <= 1 ? '#c8ccd4' : x + y < 0 ? '#8a5a30' : '#5a3418');
  for (let i = 0; i < 6; i++) px(9, 3 + i, '#8a5626');
  for (let i = 0; i < 4; i++) px(10 + (i >> 1), 5 + i, '#6a4420');
  for (let i = 0; i < 7; i++) { px(8 - i, 8 - Math.floor(i * 0.7), '#c08848'); }
  px(1, 3, '#b0b4bc'); px(2, 3, '#8a8e98'); px(1, 2, '#d0d4dc'); px(2, 2, '#b0b4bc'); px(3, 3, '#6a4420');
});

/** balon bojowy: czerwono-kremowa powłoka w pasy, liny i wiklinowy kosz */
export const ICON_BALLOON = icon((px) => {
  const W = [2, 3, 4, 4, 4, 4, 3, 2];                                 // połowa szerokości powłoki w wierszach 0–7
  W.forEach((w, y) => { for (let x = -w; x < w; x++) { const s = Math.floor((x + 8) / 2) % 2; px(7 + x, y, s ? (x < 0 ? '#e85a48' : '#b8302c') : x < 0 ? '#f6ead0' : '#d2bf98'); } });
  px(5, 8, '#8a5a34'); px(8, 8, '#8a5a34'); px(6, 8, '#ffb040'); px(7, 8, '#ffb040'); px(5, 9, '#c8a050'); px(8, 9, '#c8a050');
  for (let x = 5; x <= 8; x++) { px(x, 10, '#6a3c20'); px(x, 11, x % 2 ? '#d8b060' : '#b08840'); px(x, 12, x % 2 ? '#b08840' : '#d8b060'); }
});

// ------------------------------------------------------------------ ikony umiejętności z drzewka
type Px = (x: number, y: number, c: string) => void;
const disc = (px: Px, cx: number, cy: number, r: number, pal: [number, string][]) => {
  for (let y = -Math.ceil(r); y <= r; y++) for (let x = -Math.ceil(r); x <= r; x++) { const d = Math.hypot(x, y) / r; if (d <= 1) px(cx + x, cy + y, pal.find(([k]) => d <= k)![1]); }
};
const line = (px: Px, x0: number, y0: number, x1: number, y1: number, c: string) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) px(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c); };
const flame = (px: Px, x: number, y: number, h: number) => { for (let j = 0; j < h; j++) { const w = j < 2 ? 1 : j < h * 0.6 ? 1 : 0; for (let i = -w; i <= w; i++) px(x + i, y - j, j < h * 0.35 && !i ? '#fff6c0' : j < h * 0.65 ? '#ffb030' : '#e8502a'); } };
const SKILL_ICONS: Record<string, string> = {
  whirl: icon((px) => { for (let k = 0; k < 44; k++) { const a = k * 0.125, r = 3 + k * 0.07; px(Math.round(7 + Math.cos(a) * r), Math.round(7 + Math.sin(a) * r), k > 30 ? '#f4f8ff' : k > 16 ? '#a8b4c8' : '#6a7488'); } line(px, 5, 9, 9, 5, '#e8ecf4'); px(4, 10, '#8a5626'); }),
  chain: icon((px) => { for (let k = 0; k < 4; k++) { const x = 2 + k * 2.6, y = 11 - k * 2.6; for (const [a, b] of [[0, 0], [1, -1], [2, 0], [1, 1]]) px(Math.round(x + a), Math.round(y + b), k & 1 ? '#8a92a4' : '#d0d6e2'); } line(px, 10, 1, 13, 1, '#e8ecf4'); line(px, 13, 1, 13, 4, '#e8ecf4'); }),
  flurry: icon((px) => { line(px, 1, 11, 8, 1, '#f4f8ff'); line(px, 3, 13, 12, 3, '#ffd84a'); line(px, 5, 2, 13, 11, '#c8d0e0'); px(8, 1, '#ffffff'); px(12, 3, '#fff6c0'); }),
  parry: icon((px) => { line(px, 2, 11, 11, 2, '#e8ecf4'); line(px, 3, 11, 12, 2, '#9aa4b8'); line(px, 2, 8, 5, 11, '#ecc460'); for (const [x, y] of [[8, 8], [10, 8], [9, 7], [9, 9], [12, 9], [7, 11]]) px(x, y, '#ffe27a'); }),
  shower: icon((px) => { for (const [x, y] of [[2, 2], [6, 0], [10, 2], [4, 6], [8, 6], [12, 7]]) { for (let j = 0; j < 5; j++) px(x, y + j, '#e8dcc0'); px(x, y, '#e04a3a'); px(x, y + 5, '#a8b0bc'); } }),
  paralyse: icon((px) => { disc(px, 7, 7, 4, [[0.4, '#ffffff'], [0.75, '#9ad0ff'], [1, '#3a6ae8']]); for (const [a, b, c, d] of [[7, 0, 5, 3], [13, 6, 10, 8], [1, 9, 4, 8], [9, 13, 8, 11]]) line(px, a, b, c, d, '#e8f4ff'); }),
  pierce: icon((px) => { arrow(px, 1, 12, 11); for (const [x, y] of [[4, 5], [5, 6], [8, 9], [9, 10]]) px(x, y, '#d84a4a'); }),
  camouflage: icon((px) => { disc(px, 4, 9, 3, [[0.5, '#5e9440'], [1, '#3e7034']]); disc(px, 10, 9, 3, [[0.5, '#5e9440'], [1, '#28502c']]); disc(px, 7, 6, 4, [[0.5, '#8ab850'], [1, '#4e8438']]); px(5, 7, '#fff6c0'); px(9, 7, '#fff6c0'); }),
  quake: icon((px) => { for (let x = 1; x < 13; x++) for (let y = 9; y < 13; y++) px(x, y, y < 10 ? '#b08a5a' : '#7a5a3a'); line(px, 6, 13, 8, 10, '#1a1210'); line(px, 8, 10, 6, 8, '#1a1210'); for (const [x, y] of [[2, 5], [5, 3], [9, 4], [12, 6]]) { px(x, y, '#c8a878'); px(x + 1, y, '#8a6a48'); } }),
  firewall: icon((px) => { flame(px, 3, 12, 9); flame(px, 7, 12, 12); flame(px, 11, 12, 8); }),
  waterwalk: icon((px) => { for (const y of [9, 12]) for (let x = 0; x < 14; x++) px(x, y + (Math.floor(x / 2) & 1), '#4a9ae0'); for (let y = 2; y < 8; y++) { px(5, y, '#8a5230'); px(6, y, '#6a3c20'); } line(px, 5, 8, 10, 8, '#8a5230'); line(px, 7, 7, 9, 7, '#8a5230'); }),
  icearrow: icon((px) => { line(px, 1, 12, 5, 7, '#4a9ae0'); line(px, 5, 7, 7, 8, '#a8e8ff'); line(px, 7, 8, 12, 2, '#ffffff'); line(px, 2, 12, 6, 8, '#a8e8ff'); for (const [x, y] of [[11, 2], [12, 3], [10, 2], [12, 4], [3, 4], [10, 10]]) px(x, y, '#a8e8ff'); }),
  meteor: icon((px) => { for (let k = 0; k < 6; k++) { px(2 + k, 1 + k, '#e8602a'); px(4 + k, 1 + k, '#ffb030'); px(2 + k, 3 + k, '#ffb030'); } disc(px, 9, 9, 4, [[0.35, '#ffb040'], [0.7, '#8a6a58'], [1, '#4a3430']]); }),
  shadowblade: icon((px) => { line(px, 2, 12, 12, 2, '#c89aff'); line(px, 3, 12, 12, 3, '#5a2a8a'); line(px, 1, 9, 5, 13, '#8a8e9a'); for (const [x, y] of [[5, 5], [7, 3], [9, 9], [11, 7], [4, 8]]) { px(x, y, '#3a1a5a'); px(x + 1, y, '#1c1028'); } }),
  darkshield: icon((px) => { for (let y = 1; y < 13; y++) { const w = y < 8 ? 5 : 5 - Math.floor((y - 7) * 0.9); for (let x = -w; x <= w; x++) px(7 + x, y, Math.abs(x) === w || y === 1 ? '#8a4ad8' : x < 0 ? '#3a1a5a' : '#241038'); } line(px, 7, 4, 7, 9, '#c89aff'); line(px, 5, 6, 9, 6, '#c89aff'); }),
  curse: icon((px) => { disc(px, 7, 6, 5, [[1, '#b8a8c8']]); for (const x of [5, 9]) { px(x, 6, '#5a1a8a'); px(x, 7, '#a84af0'); px(x - 1, 6, '#5a1a8a'); } for (const x of [5, 7, 9]) { px(x, 11, '#b8a8c8'); px(x, 12, '#8a7a9a'); } px(7, 9, '#3a1a5a'); }),
  slow: icon((px) => { disc(px, 7, 9, 6, [[0.5, '#7a5e36'], [1, '#4a3a22']]); for (let k = 0; k < 14; k++) { const a = k * 0.5, r = 1 + k * 0.32; px(Math.round(7 + Math.cos(a) * r), Math.round(9 + Math.sin(a) * r * 0.6), '#c8a870'); } line(px, 6, 1, 6, 5, '#e8e0c8'); line(px, 8, 2, 8, 5, '#e8e0c8'); }),
  chainlight: icon((px) => { for (const [a, b, c2, d2] of [[2, 1, 6, 6], [6, 6, 4, 8], [4, 8, 10, 13]]) line(px, a, b, c2, d2, '#f0f8ff'); for (const [a, b, c2, d2] of [[3, 1, 7, 6], [7, 6, 5, 8], [5, 8, 11, 13]]) line(px, a, b, c2, d2, '#5a8ae8'); for (const [x, y] of [[11, 3], [12, 5], [2, 11]]) px(x, y, '#9ac8ff'); }),
  icenova: icon((px) => { for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; px(Math.round(7 + Math.cos(a) * 6), Math.round(7 + Math.sin(a) * 6), k & 1 ? '#e8faff' : '#6ab4e0'); } line(px, 7, 3, 7, 11, '#e8faff'); line(px, 3, 7, 11, 7, '#e8faff'); line(px, 4, 4, 10, 10, '#a8e0ff'); line(px, 10, 4, 4, 10, '#a8e0ff'); }),
  fireball: icon((px) => { disc(px, 8, 8, 5, [[0.35, '#fff0a0'], [0.7, '#ff9a3a'], [1, '#e04a1a']]); for (const [x, y] of [[2, 11], [1, 9], [3, 13], [4, 12]]) px(x, y, '#f07a20'); px(3, 10, '#ffd060'); }),
  gale: icon((px) => { for (const [y, x0, x1] of [[3, 1, 10], [6, 3, 13], [9, 1, 11], [12, 4, 12]]) { line(px, x0, y, x1, y, '#e8f4ff'); px(x1 + 1, y - 1, '#a8c8e8'); } }),
  implosion: icon((px) => { for (let k = 0; k < 8; k++) { const a = k * 0.785; line(px, Math.round(7 + Math.cos(a) * 6), Math.round(7 + Math.sin(a) * 6), Math.round(7 + Math.cos(a) * 3), Math.round(7 + Math.sin(a) * 3), '#c8a060'); } disc(px, 7, 7, 2, [[0.5, '#fff0c0'], [1, '#ffc860']]); }),
  portal: icon((px) => { for (let y = 1; y < 14; y++) for (let x = 2; x < 13; x++) { const d = Math.hypot((x - 7) / 5, (y - 7) / 6); if (d <= 1) px(x, y, d > 0.8 ? '#8ad0ff' : d > 0.5 ? '#3a8aff' : d > 0.25 ? '#1a5cff' : '#e8f8ff'); } }),
  earthelem: icon((px) => { for (const [x, y, w, h, c] of [[4, 4, 7, 6, '#8a7a5a'], [3, 9, 3, 4, '#6a5a40'], [9, 9, 3, 4, '#6a5a40'], [5, 1, 5, 3, '#a08a62']] as const) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c); px(6, 2, '#ffc860'); px(8, 2, '#ffc860'); line(px, 6, 6, 8, 8, '#e0a040'); px(5, 5, '#6a9a4a'); }),
  waterelem: icon((px) => { disc(px, 7, 6, 4, [[0.6, '#9ad8ff'], [1, '#3a8ae0']]); for (let y = 9; y < 14; y++) { const w = 13 - y; for (let x = -w; x <= w; x++) px(7 + x, y, x < 0 ? '#3a8ae0' : '#2a6ac0'); } px(6, 5, '#ffffff'); px(8, 5, '#ffffff'); line(px, 3, 2, 11, 2, '#c8f0ff'); }),
  fireelem: icon((px) => { flame(px, 7, 13, 12); flame(px, 4, 12, 7); flame(px, 10, 12, 8); disc(px, 7, 8, 1.6, [[1, '#3a1a10']]); px(6, 5, '#ffffff'); px(8, 5, '#ffffff'); }),
  airelem: icon((px) => { for (let k = 0; k < 40; k++) { const a = k * 0.42, r = 1 + (40 - k) * 0.14, y = 3 + k * 0.25; px(Math.round(7 + Math.cos(a) * r), Math.round(y + Math.sin(a) * 1.2), k < 14 ? '#f4f8ff' : k < 28 ? '#c8dcf0' : '#8aa8c8'); } px(6, 4, '#5a7aa8'); px(8, 4, '#5a7aa8'); }),
  headshot: icon((px) => { for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; px(Math.round(7 + Math.cos(a) * 5), Math.round(7 + Math.sin(a) * 5), '#e04a3a'); } line(px, 7, 0, 7, 4, '#f4e8d0'); line(px, 7, 10, 7, 14, '#f4e8d0'); line(px, 0, 7, 4, 7, '#f4e8d0'); line(px, 10, 7, 14, 7, '#f4e8d0'); px(7, 7, '#ffcf3a'); }),
  horseman: ICON_HORSE,
  claws: icon((px) => { for (const x of [3, 7, 11]) line(px, x, 13, x - 1, 4, '#a0784a'); for (const x of [2, 6, 10]) px(x, 3, '#e0c8a0'); }),
};
/** ikona umiejętności: z zestawu HUD (legacy) albo rysowana */
export function skillIcon(id: string, ic: Record<string, string>): string {
  const old: Record<string, string> = { power: ic.icon_sword, knockdown: ic.icon_bash, double: ICONS.double, push: ICONS.push, rotatoro: ICON_ROTATORO, firebolt: ICONS.firebolt, shield: ICONS.mshield, heal: ic.icon_heal, bless: ic.icon_light };
  return SKILL_ICONS[id] ?? old[id] ?? ICONS.push;
}
