// Mieszkańcy Tornemii, stolicy (teren, budowle i posterunki: tools/tornemia.py → world.json → tornemia). Miejsca w kaflach miasta (0–120).
import type { FolkDef } from '../game/townfolk';
import type { CityLookId } from '../chars/cityfolk';
import type { WorldInfo } from '../types';

const T = 32, HERE = [
  { x: 17.6, y: 80.8, name: 'Harbourmaster Dunstan', kind: 'citizen', look: 'dunstan', face: [1, 0], shop: 'port', lines: ['Three barges in, two out, and one captain who cannot count.', 'Tar and rope for sale. Boats are built in Riverbank – here we only load them.'] },
  { x: 21.6, y: 84.8, name: 'Odo the Ferryman', kind: 'citizen', look: 'odo', face: [1, 0], lines: ['Six sacks of grain, five on the list. Someone is about to have a long day.', 'Every barge that ties up here goes on my scroll: cargo, crew, and the excuse for being late.', 'No boat gets past the river grates without the chancellor\'s seal.'] },
  { x: 71.2, y: 92, name: 'Brother Cedric', kind: 'elder', face: [-1, 0], heal: true, lines: ['Be welcome under the towers of the Grand Cathedral. Let me see to those wounds.', 'Twice the size of the one in Stilden – and twice the draught in winter.'] },
  { x: 47, y: 31.4, name: 'Lady Ysolde', kind: 'woman', face: [1, 1], lines: ['The royal gardens are open to everyone. The roses are not.', 'Have you seen the fountain in the great square? Four of Stilden\'s would fit inside.', 'An elf by the palace gate can hear the souls trapped in steel. His name is Loftus.'] },
] as const;

/** targ: siedem straganów w dwóch rzędach (T.stalls: cztery od północy drogi, trzy od południa), sprzedawcy różnych ras; towar – logic/shop.ts → STALLS */
const TRADERS = [
  { name: 'Posy Underbough', look: 'posy', shop: 'fruit', lines: ['Sweet apples! Picked by small hands, eaten by big mouths!', 'My potatoes are bigger than my cousin. Do not tell him.'] },
  { name: 'Grukk Fishgut', look: 'grukk', shop: 'fish', lines: ['FISH. Fresh. You buy.', 'Grukk not fight now. Grukk sell fish. Fish not talk back.'] },
  { name: 'Maren', look: 'maren', shop: 'bakery', lines: ['Fresh bread! The palace eats the same loaves!', 'The flour came up the river this morning.'] },
  { name: 'Sylvaine', look: 'sylvaine', shop: 'cloth', lines: ['Woven under moonlight. Mostly because I overslept.', 'Good boots carry you further than good intentions.'] },
  { name: 'Old Mortimer', look: 'mortimer', shop: 'herbs', lines: ['These potions are excellent. I tested them while I was alive.', 'Do not worry about the smell. That is me, not the herbs.'] },
  { name: 'Brunna Claykiln', look: 'brunna', shop: 'pottery', lines: ['Dwarven clay! Drop it on a goblin and only the goblin breaks.', 'A bottle for every potion and a pot for every flower.'] },
  { name: 'Hurna Oakhide', look: 'hurna', shop: 'tools', lines: ['Axes. Picks. Handles made for real hands.', 'The last customer bent a pick. I bent it back.'] },
] as const;
/** mieszkańcy dystryktów (chars/cityfolk.ts → LOOKS): stoją (face), pracują w stronę work albo chodzą po trasie route; miejsca w kaflach miasta */
interface Resident { x: number; y: number; name: string; look: CityLookId; lines: string[]; face?: [number, number]; work?: [number, number]; route?: [number, number][] }
const RESIDENTS: Resident[] = [
  // Lion Ward – ludzie
  { x: 99.4, y: 67, name: 'Herald Wystan', look: 'herald', face: [0, 1], lines: ['Hear ye! The market is open, the gates are open, the treasury is closed.', 'The Lion Ward greets you, traveller.'] },
  { x: 86, y: 58, name: 'Wat the Carter', look: 'oar1', route: [[86, 58], [104, 58], [104, 61.4], [86, 61.4]], lines: ['Mind the wheels. Oh. I left the cart at home.', 'From the east gate to the palace in under an hour. Record of the ward.'] },
  // Silverleaf Gardens – elfy
  { x: 52.2, y: 29.6, name: 'Liriel the Gardener', look: 'sylvaine', work: [0, -1], lines: ['Speak softly. The roses are listening.', 'Silverleaf grows only where nobody shouts.'] },
  { x: 46, y: 32.2, name: 'Saelor the Warden', look: 'elfm', route: [[46, 31.6], [55, 33.6], [46, 31.6], [43.4, 34]], lines: ['Every path in these gardens leads back to the oldest tree.', 'I walk here to remember the forest.'] },
  // Tusk Yard – orkowie
  { x: 88.8, y: 31.2, name: 'Drogg the Drillmaster', look: 'orcm', work: [-1, 0], lines: ['Again! Harder! You hit like bread.', 'Dummy never complains. Best recruit I have.'] },
  { x: 94, y: 30.4, name: 'Mother Shaga', look: 'orcf', route: [[93, 30.6], [99, 30.4], [93, 30.6]], lines: ['Bones say you come far. Bones also say wipe boots.', 'The Tusk Yard sleeps little and eats much.'] },
  // Pale Quarter – nieumarli
  { x: 97, y: 88, name: 'Gravekeeper Moss', look: 'undm', route: [[97.4, 88], [91.2, 88], [93, 82.4], [91.2, 88]], lines: ['Mind the step. I did not, once.', 'It is a quiet quarter. We like it that way.'] },
  { x: 101.4, y: 89.4, name: 'Librarian Nell', look: 'undf', face: [0, 1], lines: ['The library opens at midnight. It also closes at midnight.', 'Do not feed the ravens. They have opinions.'] },
  // Barrel Row – niziołki
  { x: 49.4, y: 103, name: 'Poppy Maltwell', look: 'half', work: [1, 0], lines: ['Barrel Row ale: brewed by the small, feared by the tall.', 'One more sip and I shall know if it is ready.'] },
  { x: 45, y: 105.4, name: 'Uncle Wilfred', look: 'halm', route: [[45, 105.4], [54, 106.8], [45, 105.4]], lines: ['Out for a walk between breakfast and second breakfast.', 'Have you seen a goose? Grey, rude, about this tall?'] },
  // Horn's Wharf – minotaury
  { x: 17.2, y: 79.6, name: 'Kord the Rigger', look: 'minm', work: [1, 0], lines: ['Crates in, crates out. The river does the rest.', 'Do not stand under the crane. There is no crane. That is me.'] },
  { x: 14.4, y: 80.8, name: 'Ormund the Porter', look: 'minw', route: [[14.4, 80.8], [17, 83], [16, 87.8], [17, 83]], lines: ['Heavy? No. Boring? Yes.', 'Lift with the legs. Horns are for doors.'] },
  // Anvil Bank – krasnoludy
  { x: 16.9, y: 42.4, name: 'Helga Ironbraid', look: 'dwaf', work: [0, 1], lines: ['Hear that ring? That is honest iron.', 'The forge next door never sleeps. Neither do I.'] },
  { x: 17.2, y: 36, name: 'Miner Gundar', look: 'dwas', route: [[17.1, 38.8], [17.1, 31.4]], lines: ['Good stone under this bank. Best in the city.', 'Eight hundred steps a day. I count them.'] },
];
/** Leviathan's Rib, wioska półolbrzymów na południowym wybrzeżu (tools/tornemia_land.py) */
const VILLAGERS: Resident[] = [
  { x: 141.8, y: 132.6, name: 'Chief Brannoc Tidebreaker', look: 'giantChief', face: [0, 1], lines: ['The sea brought us the bones, the storms brought us the ships. We built the rest.', 'Speak up, little one. The wind likes to steal words here.'] },
  { x: 138.4, y: 135.4, name: 'Hroda Kettleward', look: 'giantBarb', work: [1, -1], lines: ['Fish, kelp and one boot. Do not ask about the boot.', 'The copper turns green, the stew turns brown. All is well.'] },
  { x: 130.2, y: 130, name: 'Ulf Ropebinder', look: 'giantStone', route: [[130.2, 130], [135.6, 130.6], [131, 136.4]], lines: ['Every house here once had sails. I still tie them down at night.', 'If the rope sings, a storm is coming.'] },
  { x: 140, y: 146, name: 'Old Gudmar', look: 'giantStone', face: [0, 1], lines: ['Low tide shows you everything the sea has eaten.', 'That wreck out there? My first boat. My last boat, too.'] },
  { x: 149.6, y: 131, name: 'Sten Wreckwalker', look: 'giantBarb', route: [[149.6, 130.6], [146.4, 134.6], [150.2, 141]], lines: ['Good oak. Two hundred years under salt and not one worm.', 'We never sank a ship. We only live in them.'] },
];
/** patrol kuszników: połowa łuku (rad), wolny krok */
const WATCH = { half: 0.11, speed: 13, pause: 5 };

export function tornemiaFolk(info: WorldInfo): FolkDef[] {
  const t = info.tornemia;
  if (!t) return [];
  const C = info.cellSize, at = (x: number, y: number) => { const u = x * T, v = y * T, i = Math.floor(u / C), j = Math.floor(v / C); return { cx: t.cx + i, cy: t.cy + j, u: u - i * C, v: v - j * C }; };
  return [
    { ...t.loftus, name: 'Loftus', kind: 'loftus', face: [0, 1], lines: ['Every soul remembers the beast it came from. I only help it leave.', 'Steel holds a soul tighter than any cage. Opening it takes skill, and gold.'] },
    ...HERE.map(({ x, y, ...f }) => ({ ...f, ...at(x, y), lines: [...f.lines], face: [...f.face] }) as FolkDef),
    ...TRADERS.map((f, i): FolkDef => ({ ...f, ...t.stalls[i], kind: 'trader', lines: [...f.lines], face: [0, 1] })),
    ...[...RESIDENTS, ...VILLAGERS].map(({ x, y, route, face, work, ...f }): FolkDef => ({ ...f, ...at(x, y), kind: 'citizen', face: face ?? [0, 1], work,
      route: route && { pts: route.map(([a, b]) => [t.cx * C + a * T, t.cy * C + b * T]), speed: 22, pause: 4 } })),
    ...t.crossbows.map((p): FolkDef => ({ cx: p.cx, cy: p.cy, u: p.u, v: p.v, name: 'Crossbowman', kind: 'crossbow', face: [p.fu, p.fv],
      arc: { c: t.center, r: Math.hypot(p.cx * C + p.u - t.center[0], p.cy * C + p.v - t.center[1]), a: Math.atan2(p.cy * C + p.v - t.center[1], p.cx * C + p.u - t.center[0]), ...WATCH }, lines: ['Eyes on the horizon. Always.', 'Mind the edge. It is a long way down.', 'Nothing has climbed this wall in a hundred years.'] })),
  ];
}
