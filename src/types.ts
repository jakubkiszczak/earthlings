// Dane świata z tools/worldgen.py (assets/generated/world/).
import type { NpcDef } from './entities/actors';
import type { NpcName } from './chars/npcpack';

/** [x, y, w, h, pivotX, pivotY] w atlasie sprites.png */
export type FrameRect = [number, number, number, number, number, number];

export interface Band { z: number; x: number; y: number; ax: number; ay: number; w: number; h: number }
/** big – mocniejsza, ciepła poświata (pochodnie i świece w karczmie) */
export interface WorldEnt { k: string; s: string[]; x: number; y: number; z: number; ph?: number; big?: number; /** głębokość rysowania inna niż z (np. bar karczmy i to, co za nim) */ zd?: number }

export interface CellInfo { cx: number; cy: number; name: string; biome: string; dir: string; /** za barierą mgły (Open Sea i pustynia) – sąsiadują tylko ze sobą */ isolated?: boolean;
  /** osobna kraina niestykająca się ze światem (Tornemia) – sąsiadują tylko komórki tej samej grupy */ group?: string;
  /** komórka-rama: sam teren gór za krańcem lądu (widać ją jako sąsiada, wejść się nie da) */ frame?: boolean }
export interface CellPos { cx: number; cy: number; u: number; v: number }

type Post = CellPos & { fu: number; fv: number };
/** Tornemia; punkty [u, v] globalne */
export interface TornemiaInfo {
  cx: number; cy: number; n: number; center: [number, number]; radius: number;
  /** tu stawia zwój */
  start: CellPos;
  /** strażnicy przy bramach i pałacu, kusznicy na murze, patrole */
  guards: Post[]; crossbows: Post[]; patrols: { cx: number; cy: number; route: [number, number][] }[];
  /** oś rzeki co 2 kafle (rosnące v), pół szerokości, mosty [v0, v1] i końce pomostów portu */
  river: [number, number][]; riverHalf: number; bridges: [number, number][]; jetties: [number, number][];
  /** wielkie bramy rzeczne w murze: środek, nachylenie muru (dv/du), łuk nad wodą (pół szerokości, nasada, strzałka) */
  riverGates: { g: [number, number]; slope: number; half: number; spring: number; rise: number }[];
  loftus: CellPos; fountain: [number, number]; forge: [number, number]; workshop: [number, number];
  /** bramy: środek i oś, wzdłuż której biegnie droga */
  gates: [number, number, 'u' | 'v'][];
  places: { name: string; g: [number, number] }[];
  benches: (CellPos & { axis: 'u' | 'v'; /** kierunek przodu, gdy ławka stoi pod kątem (mur Tornemii) */ n?: [number, number] })[];
  /** studnie (globalnie), miejsca sprzedawców za straganami, lwy fontanny (przesunięcia od jej środka) */
  wells: [number, number][]; stalls: CellPos[]; lions: [number, number][];
  /** cały obszar z okolicami (komórki), pastwiska i pola (globalnie), wioska półolbrzymów, wrota podziemi, wiatraki */
  land: { cx: number; cy: number; w: number; h: number };
  pastures: { g: [number, number]; w: number; h: number; kind: 'sheep' | 'pig' | 'cow'; n: number }[];
  fields: { g: [number, number]; w: number; h: number }[];
  village: { c: [number, number]; r: [number, number]; center: [number, number] };
  gate: [number, number]; mills: [number, number][];
}

/** world.json: wspólne dane świata 5×5 */
export interface WorldInfo {
  /** środek obrotu widoku (kwadrat 0…grid ma ten sam środek co cały świat) */
  grid: number;
  /** zakres komórek świata: span[0] ≤ cx, cy < span[1] */
  span?: [number, number];
  /** szczyty gór, na które da się wejść: [u, v, wysokość] globalnie */
  peaks?: [number, number, number][];
  tiles: number;
  /** bok komórki w jednostkach świata (tekselach) */
  cellSize: number;
  cells: CellInfo[];
  frames: Record<string, FrameRect>;
  /** paleta wody: 9 kolorów RGB */
  WA: [number, number, number][];
  BAYER: number[][];
  start: CellPos;
  /** odrodzenie po śmierci: przed drzwiami katedry */
  respawn?: CellPos;
  /** portal przed drzwiami sklepu (w komórce miasta) */
  shop: CellPos;
  interiors?: Record<string, InteriorInfo>;
  /** skrzynia gracza przy fontannie */
  stash?: CellPos;
  /** posterunki strażników (fu, fv – kierunek patrzenia) */
  guards?: (CellPos & { fu: number; fv: number })[];
  /** mieszkańcy miasta */
  folk?: (CellPos & { name: string; kind: 'woman' | 'elder'; lines: string[]; face: [number, number]; heal?: boolean })[];
  /** strażnicy patrolujący miasto: trasa (punkty u, v w komórce cx, cy) */
  patrols?: { cx: number; cy: number; route: [number, number][] }[];
  /** kamienna głowa w murze u stóp północnego klifu (h – poziom gruntu) */
  stoneHead?: CellPos & { h: number };
  /** północ (tools/north.py): legowiska pająków (rodzaj wyglądu), posągi golemów (kolejność budzenia), noc w Przesmyku od v bramy */
  north?: {
    lairs: (CellPos & { kind: string; lair: string })[];
    statues: (CellPos & { order: number })[];
    night: { cx: number; cy: number; v: number; fade: number };
  };
  /** Tornemia, stolica (tools/tornemia.py): n × n komórek od (cx, cy) */
  tornemia?: TornemiaInfo;
  /** cmentarzysko: ogrodzony prostokąt (u, v globalne) – tu zombie i zadanie Liwii */
  cemetery?: { u0: number; u1: number; v0: number; v1: number };
  /** wejście do krypty (globalne) */
  crypt?: { u: number; v: number; /** płomień wieży krypty (nietoperze), h – wysokość */ tower?: { u: number; v: number; h: number } };
  /** łowiska ryb w morzu i strumieniu (globalne teksele świata) */
  fishing?: { u: number; v: number; h?: number; lvl?: number }[];
  /** straganiarka na targu (komórka miasta) i strażnik bez hełmu na murze */
  vendor?: CellPos & { face?: [number, number] };
  wallGuard?: CellPos & { h: number; face?: [number, number] };
  /** wysokość tafli morza (komórka siatki chodzenia o tej wysokości = pływanie) */
  seaH?: number;
  /** lustro strumienia (pływanie w korycie i pod mostami) */
  streamH?: number;
  /** wysepki na morzu: [u, v, promień] globalnie – bez potworów */
  seaIslands?: [number, number, number][];
  /** koniec wód przybrzeżnych (globalne v): dalej gęsta mgła, przez którą łódź płynie do fogBank (prostokąt komórek w × h) */
  seaEnd?: number;
  fogBank?: { cx: number; cy: number; w?: number; h?: number };
  /** v (globalnie), przy którym na zachodniej (w) i wschodniej (e) krawędzi obszaru za mgłą zaczyna się ląd */
  bankCoast?: { w: number; e: number };
  /** v (globalnie), od którego na zachodniej (w) i wschodniej (e) krawędzi świata zaczyna się morze – tam stoi mgła */
  fogEdge?: { w: number; e: number };
  /** krawędzie lądu na krańcu świata (odcinki po 64 teksele, globalnie): normalna na zewnątrz, teren przy krawędzi lo..hi */
  /** ławki (axis – oś długości ławki w układzie świata) */
  benches?: (CellPos & { axis: 'u' | 'v'; n?: [number, number] })[];
}

/** podziemia: jeden poziom (współrzędne lokalne komórki wnętrza) */
export interface DungeonInfo {
  /** wspólna nazwa podziemi (muzyka, minimapa) i numer poziomu */
  group: 'crypt' | 'cave' | 'ship'; level: number;
  mobs: { kind: string; u: number; v: number }[];
  /** światła: [u, v, promień, barwa 0 – ciepła / 1 – zimna] – rozjaśniają postacie */
  lights: [number, number, number, number][];
  /** skrzynie: anim – numer obiektu w meta.anims, który pokazuje otwarcie */
  chests: { id: string; u: number; v: number; anim: number }[];
}

/** animowany obiekt podziemi (pochodnia, kryształ, skrzynia…): klatki w atlasie bands.webp */
export interface CellAnim {
  x: number; y: number; z: number; w: number; h: number;
  /** [ax, ay] kolejnych klatek */
  f: [number, number][];
  /** 0 – stoi na wybranej klatce (skrzynia: 0 zamknięta, 1 otwarta) */
  fps: number;
}

/** wnętrze budynku: osobny mały widok wczytywany przez portal */
export interface InteriorInfo {
  dir: string;
  name: string;
  /** gdzie staje postać po wejściu */
  spawn: [number, number];
  /** portal wyjścia */
  exit: [number, number];
  /** sprzedawca za ladą (piętro karczmy – brak) */
  npc?: [number, number];
  /** wnętrze, w którym są drzwi (piętro karczmy → karczma); brak – drzwi w świecie */
  parent?: string;
  /** wysokość podłogi */
  floor?: number;
  /** portal przed drzwiami w świecie i przesunięcie miejsca wyjścia względem niego */
  door?: CellPos;
  back?: [number, number];
  /** skrzynia do otwarcia (wrak – skrzynia kapitana) */
  chest?: [number, number];
  /** podziemia: potwory, światło, przejścia między poziomami (tools/dungeons.py); bez tego – zwykły budynek */
  dungeon?: DungeonInfo;
  /** miejsca do siedzenia (krzesła, hokery): face – kierunek twarzy, h – wysokość siedziska, front – postać przed sprite'em */
  seats?: { u: number; v: number; face: [number, number]; h: number; front?: boolean }[];
  /** rola NPC: kupiec (handel) albo karczmarz (rozmowa) */
  role?: 'shop' | 'inn';
  /** towar sklepu w Tornemii (src/logic/shop.ts STOCK); brak – zwykły sklep */
  stock?: 'weapons' | 'armour' | 'jewels' | 'alchemist';
  npcName?: string;
  /** postać z paczki NPC (sklepikarz, karczmarz) i wysokość, na której stoi (podest za barem) */
  npcPack?: NpcName;
  npcH?: number;
  /** karczmarz za ladą: rysowany pod barem (jak NpcDef.behind) */
  npcBehind?: { u: number; v1?: number; z: number };
  /** trasa kupca (spacer za ladą): punkty [u, v, postój s] i prędkość */
  npcRoute?: { pts: [number, number, number][]; speed: number };
  lines?: string[];
  /** pozostali NPC we wnętrzu (karczmarka, bard) */
  staff?: NpcDef[];
  /** zamknięty pokój woźnicy (piętro karczmy, quest „The Stone Face”): miejsce w pokoju i przed drzwiami, łóżko z woźnicą,
   *  granice pokoju (u0–u1, v < v1) */
  room?: { inside: [number, number]; out: [number, number]; bed: [number, number]; u0: number; u1: number; v1: number };
}

/** meta.json komórki: obraz terenu, pasma głębi, obiekty. Współrzędne (u, v) lokalne dla komórki. */
export interface CellMeta {
  cx: number; cy: number; name: string; biome: string;
  /** rozmiar obrazu terenu w pikselach */
  W: number; H: number;
  X0: number; Y0: number;
  /** margines: indeks teksela = u + OFF */
  OFF: number; N: number;
  /** siatka chodzenia: komórka CELL×CELL tekseli, NC×NC komórek */
  CELL: number; NC: number;
  size: number;
  /** widok (obrót co 90°), którego dotyczy obraz; brak = 0 */
  rot?: number;
  bands: Band[];
  ents: WorldEnt[];
  anims?: CellAnim[];
  /** pomosty nad bramami (u0, u1, v0, v1, wysokość) – druga warstwa chodzenia nad przejściem */
  decks?: number[][];
}

/** Układ HUD z tools/ui2.py (assets/generated/ui2/ui2.json), w pikselach natywnych. */
export interface Ui2Meta {
  portrait: { cx: number; cy: number };
  orb: { ocx: number; ocy: number; lx: number; ly: number };
  console: { h: number; oh: number; ow: number };
  tray: { w: number; h: number; numy: number; slots: [number, number, number][] };
  eq: Record<string, [number, number, number, number]>;
  stats: [number, number, number, number];
  bag: [number, number, number][];
  gold: [number, number, number, number];
  inv: { w: number; h: number; title: [number, number, number, number]; close: [number, number, number, number] };
}

/** Połączenie gry z HUD-em (zamiast globalnych zmiennych window.*). */
export interface GameBridge {
  /** mnożnik szybkości ruchu (np. wierzchowiec) */
  speed: number;
  ring(color: number): void;
  /** akcje do wyboru w okienku przypisania (bieżąca zaznaczona) */
  bindOptions(key: import('./logic/actions').BindKey): { action: import('./logic/actions').ActionId; name: string; icon: string; hud?: string; current?: boolean }[];
  /** przypisanie akcji do przycisku myszy / miejsca tacy (null – wyczyść) */
  bind(key: import('./logic/actions').BindKey, action: import('./logic/actions').ActionId | null): void;
  /** umiejętność przeciągnięta z drzewka na miejsce tacy (nieznana albo spoza klasy – nic) */
  bindSkill(key: import('./logic/actions').BindKey, id: string): void;
  /** kliknięcie w panelu ekwipunku: założony przedmiot (klucz miejsca) albo plecak (indeks) */
  invClick(kind: 'eq' | 'bag', key: string | number): void;
  /** klik w stos plecaka: mikstura – wypij, jedzenie – zjedz */
  stackClick(key: string): void;
  /** okno umiejętności rzemieślniczych (K) */
  openCrafting(): void;
  /** drzewko umiejętności (N) i mapa świata (M) */
  openSkillTree(): void;
  openMap(): void;
  openQuestLog(): void;
  /** dodanie punktu atrybutu */
  addPoint(attr: string): void;
  /** zapis i powrót do wyboru postaci */
  exitToMenu(): void;
  /** zgłoszenie błędu do obsługi gry (okno z opisem i zrzutem ekranu) */
  reportBug(): void;
  /** upuszczenie przeciąganego przedmiotu (klucz „stash:i” / „bag:i”) na okno ekwipunku */
  itemDrop(key: string): void;
  /** dusza (klucz stosu `mat:soul_…`) upuszczona na przedmiot: `bag:i` albo miejsce panelu */
  soulDrop(key: string, target: string): void;
}

export interface HudCharacter { name: string; title: string; className: string; level: number; hpMax: number; mpMax: number; exp: number; expMax: number; gold: number; portrait: string }

/** komórka panelu ekwipunku */
export interface InvCell { icon: string; color: string; tip: string; dim?: boolean; /** wolne sloty na dusze */ sockets?: number; /** zakładka plecaka */ tab?: 'weapons' | 'armor' | 'potions' | 'other' }
export interface InvView {
  /** klucze miejsc panelu: sword, shield, helm, chest, gloves, boots, ring, amulet */
  eq: Record<string, InvCell | null>;
  eqNames: Record<string, string>;
  bag: (InvCell | null)[];
  /** stosy w plecaku (mikstury, materiały) – liczniki */
  stacks: (InvCell & { key: string; count: number })[];
  stats: InvStats;
  gold: number;
  /** nierozdzielone punkty atrybutów */
  points: number;
}

/** rodzaje odporności postaci (okno ekwipunku; na razie bez przedmiotów, które je dają – zawsze 0%) */
export type ResistId = 'fire' | 'air' | 'earth' | 'water' | 'poison' | 'dark';

/** statystyki do okna ekwipunku */
export interface InvStats {
  attrs: { str: number; dex: number; agi: number; vit: number; ene: number; luc: number };
  dmg: [number, number];
  armor: number;
  /** zasięg strzału w kaflach (łowca z łukiem), inaczej null */
  range: number | null;
  speed: number;
  dodge: number;
  /** szansa trafienia bronią (%) ze Zręczności */
  hit: number;
  luck: number;
  /** szansa na trafienie krytyczne (%) – ze Szczęścia */
  crit: number;
  /** szybkość ataku: ataki na sekundę (Zwinność; laska czarodzieja – stały odstęp) */
  aspd: number;
  /** odporności (%): magia ognia, powietrza, ziemi, wody, trucizna, czarna magia */
  resist: Record<ResistId, number>;
  hpMax: number;
  manaMax: number;
  hpRegen: number;
  manaRegen: number;
  race: string;
  cls: string;
}

export interface SlotDef { key: string; icon: string; name: string; desc: string; mana?: number; cd?: number; count?: number; /** ikona 18 px z paczki HUD (assets/art/ui/hud/skills) */ hud?: string }

export interface HudApi {
  setInventory(v: InvView): void;
  /** arkusz postaci do podglądu w oknie ekwipunku */
  setHeroSheet(sheet: import('./chars/sheet').CharSheet): void;
  toggleInventory(): void;
  /** otwórz / zamknij ekwipunek (skrzynia otwiera go obok siebie) */
  showInventory(on: boolean): void;
  /** prostokąt okna ekwipunku na ekranie (null – zamknięte) */
  inventoryRect(): DOMRect | null;
  /** podpowiedź HUD po najechaniu na element */
  tip(node: HTMLElement, fn: () => string): void;
  /** miejsca tacy wg klawisza (LMB, RMB, 1–0, Q, E, R, T, Z, C, Ctrl, Shift, Tab) */
  setSlots(defs: Partial<Record<import('./logic/actions').BindKey, SlotDef | null>>): void;
  /** stan miejsca: pozostałe odnowienie, pełny czas, liczba (np. strzał), wyszarzenie */
  setSlotState(key: import('./logic/actions').BindKey, left: number, cd: number, count: number | undefined, off: boolean): void;
  setVitals(hp: number, hpMax: number, mp: number, mpMax: number): void;
  /** podświetlenie aktywnego miejsca (np. siedzenie, Tarcza magii) */
  setSlotActive(key: import('./logic/actions').BindKey, on: boolean): void;
  /** odpoczynek w siadzie (buff regeneracji) */
  setResting(on: boolean): void;
  /** mignięcie miejsca przy użyciu */
  flash(key: import('./logic/actions').BindKey): void;
  /** buff pod ramką postaci (klucz, ikona z assets/art/ui/hud/buffs, czas); null – usuń */
  setBuff(key: string, b: { icon: string; name: string; time?: string; debuff?: boolean } | null): void;
  setExp(exp: number, expMax: number): void;
  setGold(gold: number): void;
  /** krótki napis nad postacią */
  float(text: string, color: string): void;
  /** komunikat na czacie: systemowy albo (author) wypowiedź postaci */
  say(msg: string, author?: string): void;
  /** czat innego gracza (zwykły tekst, kanał ogólny) */
  chat(author: string, text: string, party?: boolean): void;
  /** przycisk i klawisz P – okno party */
  onParty: (() => void) | null;
  /** co zrobić z wiadomością wpisaną przez gracza (wspólny świat) */
  onChat: ((text: string, party: boolean) => void) | null;
  /** otwarcie czatu z kursorem w polu (rozmowa z Dagastusem); hint – podpowiedź w pustym polu, null – zwykła */
  askChat(hint: string | null): void;
  /** wspólny świat: znikają przykładowe wpisy i rozmowy udawanych graczy */
  realChat(): void;
  /** dane wybranej postaci (nazwa, poziom, HP/mana, portret) */
  setCharacter(c: HudCharacter): void;
  /** komunikat o wejściu do strefy (komórki świata) */
  zone(name: string): void;
  /** wywoływane co klatkę: pozycja głowy bohatera na ekranie */
  update(x: number, y: number, zoom: number, dt: number): void;
}
