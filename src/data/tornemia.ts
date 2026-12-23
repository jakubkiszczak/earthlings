// Mieszkańcy Tornemii, stolicy (teren, budowle i posterunki: tools/tornemia.py → world.json → tornemia). Miejsca w kaflach miasta (0–120).
import type { FolkDef } from '../game/townfolk';
import type { WorldInfo } from '../types';

const T = 32, HERE = [
  { x: 91, y: 57, name: 'Maren', kind: 'vendor', face: [0, 1], shop: 'market', lines: ['Fresh bread, sweet apples! The king eats the same ones!', 'Everything here came up the river this morning.'] },
  { x: 17.6, y: 80.8, name: 'Harbourmaster Dunstan', kind: 'captain', face: [1, 0], shop: 'port', lines: ['Three barges in, two out, and one captain who cannot count.', 'Tar and rope for sale. Boats are built in Riverbank – here we only load them.'] },
  { x: 21.6, y: 84.8, name: 'Odo the Ferryman', kind: 'fisher', face: [1, 0], lines: ['The barges carry grain, wine and gossip. Mostly gossip.', 'The river runs through the whole city and out under the wall. No boat gets past the grates without the king\'s seal.'] },
  { x: 71.2, y: 92, name: 'Brother Cedric', kind: 'elder', face: [-1, 0], heal: true, lines: ['Be welcome under the towers of the Grand Cathedral. Let me see to those wounds.', 'Twice the size of the one in Stilden – and twice the draught in winter.'] },
  { x: 47, y: 31.4, name: 'Lady Ysolde', kind: 'woman', face: [1, 1], lines: ['The royal gardens are open to everyone. The roses are not.', 'Have you seen the fountain in the great square? Four of Stilden\'s would fit inside.', 'An elf by the palace gate can hear the souls trapped in steel. His name is Loftus.'] },
] as const;

export function tornemiaFolk(info: WorldInfo): FolkDef[] {
  const t = info.tornemia;
  if (!t) return [];
  const C = info.cellSize, at = (x: number, y: number) => { const u = x * T, v = y * T, i = Math.floor(u / C), j = Math.floor(v / C); return { cx: t.cx + i, cy: t.cy + j, u: u - i * C, v: v - j * C }; };
  return [
    { ...t.loftus, name: 'Loftus', kind: 'loftus', face: [0, 1], lines: ['Every soul remembers the beast it came from. I only help it leave.', 'Steel holds a soul tighter than any cage. Opening it takes skill, and gold.'] },
    ...HERE.map(({ x, y, ...f }) => ({ ...f, ...at(x, y), lines: [...f.lines], face: [...f.face] }) as FolkDef),
    ...t.crossbows.map((p): FolkDef => ({ cx: p.cx, cy: p.cy, u: p.u, v: p.v, name: 'Crossbowman', kind: 'crossbow', face: [p.fu, p.fv], lines: ['Eyes on the horizon. Always.', 'Mind the edge. It is a long way down.', 'Nothing has climbed this wall in a hundred years.'] })),
  ];
}
