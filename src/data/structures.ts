// Budowle stawiane przez kod na terenie gry (bez przeliczania budowli w tools/worldgen.py): kuźnia w Stilden naprzeciw
// katedry (w miejscu dawnego domu), port z molo na plaży Riverbank, statek-widmo rozbity na mieliźnie przy wysepce. Położenia
// globalne (teksele), wielokrotność 4 (siatka chodzenia). Grafiki i obrysy: tools/forge_pack/structures.py
// (assets/art/props/forge|port – własne modele, tools/forge_pack/buildings2.py), statek – tools/ghostship_anim.py (assets/art/props/ghostship).
// Postacie przy budowlach: Golin (kuźnia), Stephen i kapitan Borro (port).
import type { FolkDef } from '../game/townfolk';

export interface StructDef {
  id: 'forge' | 'port' | 'workshop' | 'camp' | 'cavemouth' | 'tforge' | 'tworkshop';
  /** katalog grafik, gdy inny niż id (druga taka sama budowla) */
  art?: string;
  /** środek modelu (kotwica sprite'a) */
  g: [number, number];
  /** obrót modelu o side × 90° (np.rot90 w generatorze): przy r = 0 widok paczki side + 1, punkt modelu (x, y) → świat (−y, x) */
  side: number;
  /** punkty interakcji F (woksele modelu względem środka, układ widoku 1 paczki) */
  spots: Record<string, [number, number]>;
  /** pomost na palach: podłoga i postacie na nim wyżej o lift tekseli (pomost przed pasmami wyższego brzegu) */
  lift?: number;
  /** promień (teksele) okrągłej polany bez drzew i kamieni generatora – pola pod nimi są przechodnie */
  clear?: number;
}

export const TEXELS_PER_VOXEL = 4;

/** punkt modelu (woksele względem środka, widok 1) → obrót side → teksele świata względem środka budowli */
export function rotModel(x: number, y: number, side: number): [number, number] {
  for (let k = 0; k < ((side % 4) + 4) % 4; k++) [x, y] = [-y, x];
  return [x * TEXELS_PER_VOXEL, y * TEXELS_PER_VOXEL];
}

/** punkt modelu budowli → globalnie (teksele, wielokrotność 4) */
export function structAt(d: StructDef, x: number, y: number): [number, number] {
  const [du, dv] = rotModel(x, y, d.side);
  return [Math.round((d.g[0] + du) / 4) * 4, Math.round((d.g[1] + dv) / 4) * 4];
}

// kuźnia (model 2×): na rogu placu i południowej ulicy; side 2 – drzwi i piec (+y modelu) na −v w stronę fontanny,
// otwarta wiata z kowadłem (+x modelu) na −u przy bruku ulicy
export const FORGE: StructDef = { id: 'forge', g: [2232, 2212], side: 2, spots: { hearth: [7.5, 17.5], anvil: [15, 17.5] } };
// warsztat oblężniczy: północno-zachodni róg miasta przy murach, wrota i dziedziniec (+v) na południe; F przy stole z planami
export const WORKSHOP: StructDef = { id: 'workshop', g: [1476, 1516], side: 0, spots: { siege: [-6, 5.5] } };
// Tornemia (tools/tornemia.py FORGE_AT, WORKSHOP_AT): te same modele, wejściem na południe
export const T_FORGE: StructDef = { ...FORGE, id: 'tforge', art: 'forge', g: [52928, 1516], side: 0 };
export const T_WORKSHOP: StructDef = { ...WORKSHOP, id: 'tworkshop', art: 'workshop', g: [52904, 2144] };
// port: nabrzeże na linii brzegu, molo w morze (+v)
export const PORT: StructDef = { id: 'port', g: [1890, 4380], side: 0, lift: 6, spots: { shipyard: [0, -8.4] } };
// obozy bandytów (własny model: tools/camp.py, wymiary pod bohatera): Dark Forest i Hills, z dala od dróg; miejsca z tools/camp_spots.py
const CAMP_SPOTS: StructDef['spots'] = { fire: [11.5, 6.5], back: [11.5, -2], right: [22.5, 10.5], left: [4, 13.5] };
export const CAMPS: StructDef[] = [
  { id: 'camp', g: [4880, -816], side: 0, spots: CAMP_SPOTS, clear: 250 }, // Dark Forest (3,-1)
  { id: 'camp', g: [4496, 2208], side: 0, spots: CAMP_SPOTS, clear: 112 }, // Hills (3,1)
  { id: 'camp', g: [3328, -848], side: 0, spots: CAMP_SPOTS, clear: 250 }, // Gloomwood (2,-1)
  { id: 'camp', g: [368, 960], side: 0, spots: CAMP_SPOTS, clear: 250 }, // Oldwood (0,0)
  { id: 'camp', g: [-976, 3600], side: 0, spots: CAMP_SPOTS, clear: 250 }, // Mournwood (-1,2)
  { id: 'camp', g: [3184, 4416], side: 0, spots: CAMP_SPOTS, clear: 112 }, // Driftwood Coast (2,3)
  { id: 'camp', g: [1700, 11060], side: 0, spots: CAMP_SPOTS, clear: 250 }, // Sunscar Desert (1,8)
  { id: 'camp', g: [3330, 11000], side: 0, spots: CAMP_SPOTS, clear: 250 }, // Sunscar Desert (2,8)
  { id: 'camp', g: [2660, 12170], side: 0, spots: CAMP_SPOTS, clear: 250 }, // Sunscar Desert (2,9)
];
/** wylot jaskini Ironroot u południowych stóp Stormhornu (model: tools/cavemouth.py); portal – tools/dungeons.py CAVE_DOOR */
export const CAVE_MOUTH: StructDef = { id: 'cavemouth', g: [4512, 1180], side: 0, spots: {} };
/** miejsca bandytów przy ogniu (pierwszy – łucznik) */
export const CAMP_SEATS = ['back', 'right', 'left'] as const;
export const campPoint = (d: StructDef, name: string): [number, number] => structAt(d, d.spots[name][0], d.spots[name][1]);
export const STRUCTS: StructDef[] = [FORGE, WORKSHOP, T_FORGE, T_WORKSHOP, PORT, CAVE_MOUTH, ...CAMPS];

/** strefa spokoju wokół portu i obozów bandytów (teksele świata): inne potwory się w niej nie pojawiają i krążąc do niej nie wchodzą –
 *  tylko goniąc gracza */
export function calmZone(gu: number, gv: number): boolean {
  if (CAMPS.some((c) => Math.hypot(gu - c.g[0], gv - c.g[1]) < 200)) return true;
  const du = gu - PORT.g[0], dv = gv - PORT.g[1];
  return du > -400 && du < 400 && dv > -400 && dv < 360;
}

/** statek-widmo (1,2× paczki) na Open Sea (komórka 2,6, za mgłą): środek kadłuba na linii wody, dziób w stronę −u,
 * rufa osadzona na zachodnim brzegu wyspy (tools/worldgen.py FOG_ISLAND, GHOST_G); kolizja – elipsa */
export const GHOST = { g: [3006, 8628] as [number, number], heading: [-1, 0] as [number, number], half: [154, 54] as [number, number] };
/** portal do wnętrza (na brzegu wyspy przy rufie) – to samo co interiors.ghostship.door w world.json (GHOST_DOOR_G) */
export const GHOST_DOOR: [number, number] = [3164, 8592];

/** trasa kapitana Borro po molo (lokalnie w komórce 1,3): od wejścia z nabrzeża do głowicy */
export const CAPTAIN_ROUTE: [number, number][] = [[-10.15, -7], [-10.15, 33.6], [-5.6, 42], [-10.15, 33.6]].map(([x, y]) => {
  const [u, v] = structAt(PORT, x, y);
  return [u - 1280, v - 3840] as [number, number];
});

/** trasa Golina (lokalnie w komórce 1,1): od kowadła przed piec i z powrotem – powoli, z postojami */
export const GOLIN_ROUTE: [number, number][] = [[22.5, 16.5], [9, 16.5]].map(([x, y]) => {
  const [u, v] = structAt(FORGE, x, y);
  return [u - 1280, v - 1280] as [number, number];
});

/** ławka stylistki Clary: przy ścianie domu na północ od straganu Amary (komórka 1,1; wzdłuż u, twarzą do +v); pola nie do przejścia.
 *  Ławka rysowana kodem (Townfolk) spritem bench_r0/r1 z atlasu świata */
export const STYLIST_BENCH = { g: [1280 + 390, 1280 + 299] as [number, number], half: [20, 6] as [number, number], lift: 16 };

/** postacie przy budowlach (globalne → lokalne w komórce 1,3) */
export const STRUCT_FOLK: FolkDef[] = [
  {
    // stylistka: siedzi na ławce (STYLIST_BENCH), za opłatą zmienia fryzurę i kolor włosów (src/ui/stylist.ts)
    cx: 1, cy: 1, u: STYLIST_BENCH.g[0] - 1280, v: STYLIST_BENCH.g[1] - 1280 - 3, name: 'Clara', kind: 'stylist', face: [0, 1],
    lines: ['Hair grows back, regrets do not. So let me choose the cut!', 'A new cut and a new colour, one price. Everyone in Stilden comes to me.', 'Even heroes need a trim now and then.'],
  },
  {
    cx: 1, cy: 1, u: structAt(FORGE, 22.5, 16.5)[0] - 1280, v: structAt(FORGE, 22.5, 16.5)[1] - 1280, name: 'Golin', kind: 'smith', face: [1, 2], train: ['mining', 'smithing', 'siegecraft'],
    lines: ['Ore is the bones of the earth. Dig it, smelt it, beat it into shape.', 'Four lumps of ore make one good bar. Bring them to my hearth.',
      'Strike while the iron is hot – and mind the heat!', 'A pickaxe you can buy from Mailo. The rest you learn from me.',
      'The siege workshop stands in the north-west corner, by the walls. Bring wood, rope and iron and build a catapult.'],
  },
  {
    // wędkarz na głowicy molo, przodem do morza – łowi (pętla z paczki npc_kapitan_wedkarz), uczy łowienia
    cx: 1, cy: 3, u: structAt(PORT, -1.4, 46.2)[0] - 1280, v: structAt(PORT, -1.4, 46.2)[1] - 3840, name: 'Stephen', kind: 'angler', face: [0, 1], train: 'fishing',
    lines: ['Shh… you will scare the fish. Patience, a steady hand and a quick strike – that is fishing.', 'The big ones live in deep water. You need a better rod for them.',
      'Bring me proof of your catches and I will teach you more.', 'Out by the far island there is a wreck. Nobody who went aboard talks about it.'],
  },
  {
    // kapitan Borro przechadza się po molo (CAPTAIN_ROUTE), uczy szkutnictwa, sprzedaje smołę i linę
    cx: 1, cy: 3, u: CAPTAIN_ROUTE[0][0], v: CAPTAIN_ROUTE[0][1], name: 'Captain Borro', kind: 'captain', face: [0, 1], train: 'shipbuilding', shop: 'port',
    lines: ['Forty years at sea, lad. Now I teach others to build what keeps them afloat.', 'Want a boat? Bring wood, nails and tar – the shipyard is right here.',
      'Tar and rope I sell. Nails you get from Golin at the forge in town.', 'A boat is only as good as its seams. Tar them well.'],
  },

];
