// Walka: potwory (statystyki, AI), obrażenia, umiejętności, doświadczenie. Czysta logika bez grafiki –
// współrzędne globalne w tekselach świata (gu, gv), czas w sekundach. Do przeniesienia na serwer.
import { BALANCE } from '../data/balance';
import { SKILL_DEFS, treeOf, type SkillDef, type SkillId } from '../data/skills';
import { clearLine } from './nav';
import { EXP_TO_NEXT, kitOf, levelCurve, MAX_LEVEL, type Attributes, type ClassId, type Race } from './character';

export type MobKind = 'shark' | 'pirate' | 'pirate_ship' | 'wolf' | 'skeleton' | 'zombie' | 'spider' | 'golem' | 'bandit'
  | 'vampire' | 'wraith' | 'bat' | 'butterfly' | 'goblin' | 'goblin_sniper' | 'goblin_shaman' | 'scorpion' | 'worm';
export type Vec = [number, number];

export interface MobDef {
  name: string; hp: number; dmg: number; exp: number;
  /** poziom, którego dotyczą statystyki (inne poziomy – mobDef) */
  level: number;
  /** kategoria wielkości: małe (wilk, zombie, szkielet) przewraca Trzęsienie ziemi, ciężkich (heavy) nie ruszy łańcuch */
  size?: string;
  /** lata – wstrząs ziemi go nie przewraca */
  flying?: boolean;
  /** obrażenia nie rosną z poziomem potwora */
  fixedDmg?: boolean;
  /** zdrowie nie rośnie z poziomem potwora (motyl) */
  fixedHp?: boolean;
  /** Zwinność podana wprost zamiast liczonej z poziomu */
  agi?: number;
  /** tekseli na sekundę */
  speed: number;
  /** promień zauważenia gracza */
  aggro: number;
  /** odstęp między atakami (s) */
  atkEvery: number;
  /** zasięg ataku */
  range: number;
  /** pancerz: obrażenia od gracza × 100 / (100 + def) */
  def?: number;
  /** długość animacji ataku (s; domyślnie ATTACK_ANIM) i chwila trafienia od jej początku (bez – od razu) */
  atkAnim?: number;
  hitAt?: number;
  /** po ilu sekundach od śmierci wraca (domyślnie RESPAWN) */
  respawn?: number;
  /** ugryzienie zatruwa (BALANCE.poison) */
  poison?: boolean;
  /** posąg (golem): budzi się, gdy gracz podejdzie na tyle tekseli */
  wake?: number;
  /** zakopuje się w piasku (skorpion): szybkość pod ziemią, z jakiej odległości wychodzi, kiedy znowu się zakopuje */
  burrow?: { speed: number; out: number; lose: number; stay: number };
  /** mieszkaniec obozu: w spoczynku siedzi przy ogniu; na tyle tekseli odchodzi od obozu, potem wraca */
  camp?: number;
  /** strzela z dystansu (zdarzenie shoot zamiast attack) */
  ranged?: boolean;
  /** czym strzela (domyślnie strzała) */
  missile?: string;
  /** wampir: część maks. zdrowia odzyskiwana po każdym trafieniu; upiór: część maks. many zabierana trafieniem */
  leech?: number;
  manaDrain?: number;
  /** szaman: leczy gobliny (shamanHeals) */
  heals?: boolean;
}

export const MOBS: Record<MobKind, MobDef> = BALANCE.mobs;
/** morskie: prowadzi je osobna logika każdego klienta (rekiny, statek piracki) – nie serwer ani zwykłe AI potworów */
export const isSeaMob = (k: MobKind) => k === 'shark' || k === 'pirate' || k === 'pirate_ship';
/** promień trafienia pociskiem lecącym w kierunku */
export const hitRadius = (k: MobKind) => (k === 'pirate_ship' ? 48 : 12);
const BANDIT_ARCHER: MobDef = { ...BALANCE.mobs.bandit, ...BALANCE.banditArcher };
/** statystyki potwora z uwzględnieniem odmiany (bandyta-łucznik) */
const baseDef = (m: { kind: MobKind; variant?: string }): MobDef => (m.kind === 'bandit' && m.variant === 'archer' ? BANDIT_ARCHER : MOBS[m.kind]);
const ML = BALANCE.mobLevels, defCache = new Map<string, MobDef>();
const grow = (k: { mul: number; pow: number }, level: number) => 1 + k.mul * levelCurve(level, k.pow);
/** ile razy mocniej bije potwór na swoim poziomie niż na poziomie ze statystyk (trucizna, podpalenie) */
export const mobPower = (m: { kind: MobKind; level?: number }) => MOBS[m.kind].fixedDmg ? 1 : grow(ML.dmg, m.level ?? MOBS[m.kind].level) / grow(ML.dmg, MOBS[m.kind].level);
/** statystyki potwora na jego poziomie (zdrowie, obrażenia i exp rosną z poziomem) */
export function mobDef(m: { kind: MobKind; variant?: string; level?: number }): MobDef {
  const b = baseDef(m), L = m.level ?? b.level;
  if (L === b.level) return b;
  const key = `${m.kind}|${b === BANDIT_ARCHER}|${L}`;
  let d = defCache.get(key);
  if (!d) {
    const k = (g: { mul: number; pow: number }) => grow(g, L) / grow(g, b.level);
    d = { ...b, level: L, hp: b.fixedHp ? b.hp : Math.round(b.hp * k(ML.hp)), dmg: b.fixedDmg ? b.dmg : Math.round(b.dmg * k(ML.dmg)), exp: Math.round(b.exp * k(ML.exp)) };
    defCache.set(key, d);
  }
  return d;
}
/** Zręczność i Zwinność potwora (szansa trafienia w obie strony) */
export const mobDex = (m: { kind: MobKind; level?: number }) => Math.max(1, Math.round(ML.dex.base + ML.dex.per * (m.level ?? MOBS[m.kind].level) + (ML.dex.kind[m.kind] ?? 0)));
export const mobAgi = (m: { kind: MobKind; level?: number; slow?: number }) => Math.max(1, Math.round((m.slow && m.slow > 0 ? 1 - BALANCE.skills.slow.cut : 1) * (MOBS[m.kind].agi ?? ML.agi.base + ML.agi.per * (m.level ?? MOBS[m.kind].level) + (ML.agi.kind[m.kind] ?? 0))));
/** typowy przeciwnik na poziomie bohatera – do okna ekwipunku */
export const typicalDex = (level: number) => Math.round(ML.dex.base + ML.dex.per * level);
export const typicalAgi = (level: number) => Math.round(ML.agi.base + ML.agi.per * level);
/** zakres poziomów potworów krainy (komórka mapy albo poziom podziemi, np. crypt2) */
export const zoneLevels = (biome: string, cx?: number, cy?: number): [number, number] => ML.cells[`${cx},${cy}`] ?? ML.zones[biome] ?? [1, 3];
export const rollLevel = ([lo, hi]: [number, number], rng: () => number) => lo + Math.floor(rng() * (hi - lo + 1));

/** rodzaj obrażeń: cięcie (miecz), obuch (maczuga), strzała, magia, ogień */
export type DmgType = 'slash' | 'blunt' | 'arrow' | 'magic' | 'fire' | 'earth' | 'water' | 'dark';
/** osłabienia celu: klątwa (pancerz, obrażenia i odporności × (1 − cut)), Ostrze cieni (odporność na mrok − weak) */
export interface MobMods { curse?: number; darkWeak?: number }
/** odporność potwora na rodzaj obrażeń (0.3 = 30%, ujemna – podatność) */
export const mobResist = (kind: MobKind, type: DmgType, mods: MobMods = {}): number =>
  (BALANCE.mobResist[kind]?.[type] ?? 0) * (mods.curse ? 1 - BALANCE.skills.curse.cut : 1) - (type === 'dark' && mods.darkWeak ? BALANCE.skills.shadowblade.weak : 0);
/** obrażenia po odporności potwora na dany rodzaj (co najmniej 1) */
export function resisted(kind: MobKind, dmg: number, type: DmgType, mods: MobMods = {}): number {
  const r = mobResist(kind, type, mods);
  if (r) dmg = Math.max(1, Math.round(dmg * (1 - r)));
  const d = (MOBS[kind].def ?? 0) * (mods.curse ? 1 - BALANCE.skills.curse.cut : 1);
  return d ? afterArmor(dmg, d) : dmg;
}

export const CLEAVE_TARGETS = BALANCE.cleaveTargets;
/** losowy podział obrażeń na n celów: części całkowite, każda ≥ 1 (gdy dmg ≥ n), suma = dmg */
export function splitDamage(dmg: number, n: number, rng: Rng): number[] {
  if (n <= 1) return [dmg];
  const w = Array.from({ length: n }, () => 0.15 + rng());
  const sw = w.reduce((a, b) => a + b, 0);
  const parts = w.map((x) => Math.max(dmg >= n ? 1 : 0, Math.floor((dmg * x) / sw)));
  let rest = dmg - parts.reduce((a, b) => a + b, 0);
  for (let i = 0; rest !== 0; i = (i + 1) % n) {
    if (rest > 0) { parts[i]++; rest--; } else if (parts[i] > 1) { parts[i]--; rest++; }
  }
  return parts;
}

export const RESPAWN = BALANCE.respawn;          // s od zabicia (w losowym miejscu komórki)
export const CORPSE_TIME = 3;       // s widoczności ciała
export const ATTACK_ANIM = 0.35;    // s animacji ataku
export const MELEE_RANGE = BALANCE.meleeRange;
export const BOW_RANGE = BALANCE.bowRange;       // ok. 5,6 kafla na start (8 kafli − 30%)
export const TILE = 32;
/** zasięg ciosu wręcz (teksele) z zasięgu broni w kaflach: 1 kafel = dawny MELEE_RANGE (34), każdy następny +32 */
export const meleeReach = (w?: { reach?: number } | null): number => MELEE_RANGE + ((w?.reach ?? 1) - 1) * TILE;
export const PLAYER_ATTACK_EVERY = BALANCE.playerAttackEvery;
/** odstęp zwykłych ataków łukiem i bronią ręczną (s) ze Zwinności */
export const attackInterval = (agi: number) => {
  const a = BALANCE.attackSpeed;
  return Math.max(a.min, Math.round((a.base - a.perAgi * (agi - a.atAgi)) * 1000) / 1000);
};
/** szansa (%) trafienia ciosem albo strzałą: Zręczność atakującego przeciw Zwinności celu (BALANCE.hitCurve) */
export function hitChance(dex: number, agi: number): number {
  const P = BALANCE.hitCurve, d = dex - agi;
  if (d <= P[0][0]) return P[0][1];
  for (let i = 1; i < P.length; i++) if (d <= P[i][0]) return P[i - 1][1] + ((P[i][1] - P[i - 1][1]) * (d - P[i - 1][0])) / (P[i][0] - P[i - 1][0]);
  return P[P.length - 1][1];
}
/** o ile sekund Zręczność skraca rzucanie czarów */
export const castCut = (dex: number) => Math.floor(Math.max(0, dex - BALANCE.castDex.fromDex) / 10) * BALANCE.castDex.perTen;
/** czas rzucania czaru o bazowym czasie t przy danej Zręczności */
export const castTime = (t: number, dex: number) => Math.max(t * BALANCE.castDex.minPart, t - castCut(dex));
/** potwór przestaje gonić bohatera dalej niż tyle tekseli */
export const MOB_LEASH = BALANCE.mobLeash;
/** odrzut Odpychającej strzały (teksele): 4 kafle, +1 za każde 10 Zręczności ponad 40 i za rangę */
export const knockback = (dex: number, extra = 0) => {
  const K = BALANCE.knockback;
  return (K.tiles + Math.floor(Math.max(0, dex - K.fromDex) / K.perDex) + extra) * TILE;
};
/** czas (odnowienie, odstęp) skracany Zręcznością: t przy at punktach, −per za każdy następny, najmniej min */
export const dexTime = (t: number, dex: number, at: number, per: number, min: number) => Math.max(min, Math.round((t - per * Math.max(0, dex - at)) * 1000) / 1000);
/** odstęp pocisków magii czarodzieja */
export const boltInterval = (dex: number) => { const B = BALANCE.magicBolt; return dexTime(B.every, dex, B.atDex, B.perDex, B.min); };
export const STUN_TIME = BALANCE.stunTime;
/** odskok (prawy przycisk myszy) */
export const DASH_DIST = BALANCE.dash.dist;        // 2 kafle
export const DASH_TIME = BALANCE.dash.time;
export const DASH_CD = BALANCE.dash.cooldown;
export const DASH_IFRAMES = BALANCE.dash.iframes;   // s bez obrażeń

/** zasięg łuku: BOW_RANGE + 1 kafel za każde 10 Zręczności powyżej 20 */
export const bowRange = (dex: number) => BOW_RANGE + Math.floor(Math.max(0, dex - 20) / 10) * TILE;
export const STAFF_RANGE = BALANCE.staffRange;
/** zasięg czarów: podstawa (×1,3 względem dawnej) + 1 kafel × 1,3 za każde 10 Inteligencji ponad 25 */
export const staffRange = (ene: number) => STAFF_RANGE + Math.round(Math.floor(Math.max(0, ene - 25) / 10) * TILE * 1.3);

/** siedzenie: dodatkowe +100 HP na minutę (na sekundę) */
/** regeneracja w siadzie na sekundę: część maksimum (zdrowie i mana) */
export const sitRegen = (max: number) => max * BALANCE.sitRegenPerMin / 60;

/** odnawianie zdrowia: +30 HP na minutę za każde pełne 10 Witalności (na sekundę) */
export const hpRegen = (vit: number) => (Math.floor(vit / 10) * BALANCE.vitRegenPerMin) / 60;

export type Rng = () => number;

export interface Mob {
  level: number;
  id: number;
  kind: MobKind;
  cell: [number, number];
  home: Vec;
  pos: Vec;
  hp: number;
  state: 'idle' | 'chase' | 'return' | 'dead';
  stun: number;
  atkCd: number;
  /** czas od rozpoczęcia ataku (animacja), <0 = brak */
  atkT: number;
  deadT: number;
  wander: Vec | null;
  wanderT: number;
  /** obrażenia zadane przez gracza (podział doświadczenia, gdy dobije go ktoś inny) */
  heroDmg?: number;
  /** podpalenie: pozostałe sekundy i licznik do następnego „tyknięcia” obrażeń */
  burn?: number;
  burnAcc?: number;
  burnDps?: number;
  /** unieruchomienie (Paraliżująca strzała): nie chodzi, ale atakuje w swoim zasięgu; zamrożenie (Lodowa strzała): nic nie robi (s) */
  root?: number;
  frozen?: number;
  /** spowolnienie (czar Spowolnienie): ruch, ataki i uniki wolniejsze o BALANCE.skills.slow.cut (pozostałe s) */
  slow?: number;
  /** żywiołak, którego potwór teraz bije zamiast bohatera (id; tylko świat lokalny) */
  decoy?: number;
  /** klątwa i podatność na mrok po Ostrzu cieni (pozostałe s) */
  curse?: number;
  darkWeak?: number;
  /** ciągnięty łańcuchem – AI stoi, pozycją steruje umiejętność gracza */
  dragged?: boolean;
  /** po śmierci gracza: potwór zostaje tam, gdzie stał, i krąży wokół tego miejsca (bez powrotu do domu) */
  rest?: Vec | null;
  knock: { dir: Vec; left: number } | null;
  /** kierunek patrzenia (ekranowo: dx = du - dv) */
  face: Vec;
  moving: boolean;
  /** jak długo gracz jest poza zasięgiem (np. na murze) – po MOB_GIVE_UP potwór wraca */
  unreachT: number;
  /** wygląd (pająki: venom / cave / crystal) */
  variant?: string;
  /** stałe miejsce (legowisko, posąg): po odrodzeniu wraca do domu, bez losowania miejsca */
  fixed?: boolean;
  /** golem: posąg (nietykalny, nie atakuje); kolejność budzenia; czas od początku przebudzenia (−1 – nie budzi się) */
  dormant?: boolean;
  order?: number;
  wakeT?: number;
  /** skorpion: ile s trwa jeszcze zakopywanie i od ilu s jest na powierzchni (zakopany = dormant) */
  digT?: number;
  upT?: number;
  /** atak z opóźnionym trafieniem (hitAt): czeka na zadanie obrażeń */
  hitDue?: boolean;
  /** obóz bandytów: numer obozu, kierunek patrzenia na ogień, czy siedzi, czas siadania / siedzenia i wstawania (s; −1 – nie wstaje) */
  campId?: number;
  seatFace?: Vec;
  seated?: boolean;
  sitT?: number;
  riseT?: number;
  /** obchodzenie przeszkody w pościgu: kierunek i pozostały czas (s) */
  detour?: { dir: Vec; t: number };
  /** droga omijająca przeszkody (mosty, ściany): kolejne punkty, cel, dla którego ją liczono, i czas do ponownego sprawdzenia */
  path?: Vec[];
  pathTo?: Vec;
  pathT?: number;
  /** jak długo nie może ruszyć w drodze powrotnej (potem wraca od razu na miejsce) */
  stuckT?: number;
  /** szaman: czas do następnego leczenia */
  healCd?: number;
}

/** droga z gry: punkty, null – nie ma, undefined – w tej klatce już policzono inną (spróbuj w następnej) */
export type Nav = (from: Vec, to: Vec) => Vec[] | null | undefined;

/** największa różnica wysokości, przy której potwór może zaatakować (mur ma 120, poziom terenu 24) */
export const MOB_MAX_DH = BALANCE.mobMaxHeightDiff;
const MOB_GIVE_UP = BALANCE.mobGiveUp;

export const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function makeMob(id: number, kind: MobKind, cell: [number, number], home: Vec, level: number = MOBS[kind].level): Mob {
  return {
    id, kind, level, cell, home: [home[0], home[1]], pos: [home[0], home[1]], hp: mobDef({ kind, level }).hp, state: 'idle',
    stun: 0, atkCd: 0, atkT: -1, deadT: 0, wander: null, wanderT: 2, rest: null, burn: 0, burnAcc: 0, heroDmg: 0, knock: null, face: [1, 0], moving: false, unreachT: 0,
    ...(MOBS[kind].wake ? { dormant: true, wakeT: -1, fixed: true, face: [0, 1] as Vec } : {}),
    ...(MOBS[kind].burrow ? { dormant: true, wakeT: -1, digT: 0, upT: 0 } : {}),
  };
}

/** siadanie i wstawanie bandyty (s) – animacje sit_down / stand_up paczki */
export const SIT_TIME = 0.28;
export const RISE_TIME = 0.3;
/** bandyta na swoim miejscu w obozie (seat), twarzą do ognia (fire) */
export function makeBandit(id: number, cell: [number, number], seat: Vec, fire: Vec, campId: number, archer: boolean, level?: number): Mob {
  const m = makeMob(id, 'bandit', cell, seat, level);
  const face: Vec = [fire[0] - seat[0], fire[1] - seat[1]];
  return Object.assign(m, { variant: archer ? 'archer' : 'club', fixed: true, campId, seatFace: face, face: [face[0], face[1]], seated: true, sitT: SIT_TIME, riseT: -1 });
}
/** gdy jeden bandyta z obozu goni bohatera, wstają też pozostali (o ile bohater jest niedaleko obozu) */
export function alertCamp(bandits: Mob[], player: Vec, flying = false) {
  for (const a of bandits) {
    if (a.state !== 'chase') continue;
    for (const b of bandits) if (b !== a && (!flying || mobDef(b).ranged) && b.campId === a.campId && b.state === 'idle' && dist(b.home, player) <= mobDef(b).aggro * 1.5) b.state = 'chase';
  }
}

/** czas przebudzenia golema (s) – animacja awaken paczki */
export const GOLEM_WAKE_TIME = 1.1;
/** skorpion: wyjście z piasku (s) – animacja awaken paczki; zakopanie – dig */
export const EMERGE_TIME = 0.45;
export const DIG_TIME = 0.36;
export const wakeTime = (k: MobKind) => (MOBS[k].burrow ? EMERGE_TIME : GOLEM_WAKE_TIME);
/** golem rozpada się w gruz (s) – po tym czasie leży gruz; składanie przed odrodzeniem trwa tyle samo */
export const GOLEM_BREAK_TIME = 0.94;

/**
 * Golemy Przesmyku budzą się po kolei, jeden naraz: gdy żaden nie walczy (nie budzi się, nie goni, nie wraca),
 * budzi się pierwszy posąg wg kolejności, do którego gracz podszedł na `wake` tekseli. Zwraca obudzonego.
 */
export function wakeNextGolem(golems: Mob[], player: Vec, alive = true): Mob | null {
  if (!alive) return null;
  if (golems.some((g) => !g.dormant && g.state !== 'dead')) return null;
  const next = golems.filter((g) => g.dormant && g.state !== 'dead').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const g of next) {
    if (dist(g.pos, player) <= (MOBS[g.kind].wake ?? 0)) { g.dormant = false; g.wakeT = 0; g.face = [player[0] - g.pos[0], player[1] - g.pos[1]]; return g; }
  }
  return null;
}

/** skorpion znika w piasku: nietykalny (dormant), przez DIG_TIME s kopie w miejscu */
export function bury(m: Mob) {
  m.dormant = true; m.wakeT = -1; m.digT = DIG_TIME; m.upT = 0; m.atkT = -1; m.hitDue = false; m.moving = false; m.wander = null; m.path = undefined;
}

/** skorpion pod piaskiem: czeka w kopczyku, podchodzi do bohatera i wychodzi tuż przy nim */
function underground(m: Mob, def: MobDef, dt: number, player: PlayerSense, aggro: number, walk: (gu: number, gv: number) => boolean, rng: Rng,
  heightAt?: (gu: number, gv: number) => number, nav?: Nav) {
  const B = def.burrow!, dp = dist(m.pos, player.pos), dh = dist(m.pos, m.home);
  if ((m.digT ?? 0) > 0) { m.digT = Math.max(0, m.digT! - dt); return; }
  const seen = player.alive && player.aggroCap !== 0;
  if (m.state !== 'chase') {
    m.hp = Math.min(def.hp, m.hp + def.hp * 0.2 * dt);
    if (seen && dp < aggro && (player.h == null || !heightAt || Math.abs(heightAt(m.pos[0], m.pos[1]) - player.h) <= MOB_MAX_DH)) m.state = 'chase';
    else if (dh > 40) {
      m.state = 'return';
      m.moving = pursue(m, m.home, B.speed * dt, dt, walk, rng, nav);
      m.stuckT = m.moving ? 0 : (m.stuckT ?? 0) + dt;
      if (m.stuckT > 1.5) { m.pos = [m.home[0], m.home[1]]; m.stuckT = 0; m.path = undefined; }
    } else m.state = 'idle';
    return;
  }
  if (!seen || dp > MOB_LEASH) { m.state = 'return'; m.unreachT = 0; m.path = undefined; return; }
  faceTo(m, player.pos);
  const level = player.h == null || !heightAt || Math.abs(heightAt(m.pos[0], m.pos[1]) - player.h) <= MOB_MAX_DH;
  if (dp <= B.out && level) { m.dormant = false; m.wakeT = 0; m.upT = 0; m.atkCd = 0.15; m.path = undefined; m.unreachT = 0; return; }
  m.moving = pursue(m, player.pos, B.speed * dt, dt, walk, rng, nav);
  // nie może dojść (woda, skarpa) – po chwili rezygnuje
  m.unreachT = m.moving && dp > B.out ? 0 : m.unreachT + dt;
  if (m.unreachT > MOB_GIVE_UP) { m.state = 'return'; m.unreachT = 0; }
}

/** krok ruchu z omijaniem przeszkód (ślizg wzdłuż osi); zwraca czy się ruszył */
export function stepToward(pos: Vec, target: Vec, maxStep: number, walk: (gu: number, gv: number) => boolean): boolean {
  const dx = target[0] - pos[0], dy = target[1] - pos[1], d = Math.hypot(dx, dy);
  if (d < 0.01) return false;
  const s = Math.min(maxStep, d);
  const nx = pos[0] + (dx / d) * s, ny = pos[1] + (dy / d) * s;
  if (walk(nx, ny)) { pos[0] = nx; pos[1] = ny; return true; }
  if (Math.abs(dx) > 0.01 && walk(pos[0] + Math.sign(dx) * s, pos[1])) { pos[0] += Math.sign(dx) * s; return true; }
  if (Math.abs(dy) > 0.01 && walk(pos[0], pos[1] + Math.sign(dy) * s)) { pos[1] += Math.sign(dy) * s; return true; }
  return false;
}

export type MobEvent =
  | { type: 'attack'; mob: Mob; dmg: number; dmgType?: DmgType; poison?: boolean; /** pocisk – dosięga też balonu */ air?: boolean }
  | { type: 'shoot'; mob: Mob; dmg: number }
  | { type: 'heal'; mob: Mob; target: Mob; amount: number }
  | { type: 'respawn'; mob: Mob };

export interface PlayerSense {
  pos: Vec; alive: boolean;
  /** wysokość terenu pod graczem; razem z heightAt potwora – brak ataku przy dużej różnicy wysokości */
  h?: number;
  /** podziemia: czy z punktu widać bohatera (ściany zasłaniają); bez tego – zawsze widać */
  sees?: (from: Vec) => boolean;
  /** bohater leci balonem: dosięgną go tylko strzelający, różnica wysokości nie ma znaczenia */
  flying?: boolean;
  /** najdalsza odległość zauważenia (niziołek – 5 kafli; 0 – Kamuflaż: potwory nie widzą i przestają gonić) */
  aggroCap?: number;
}

/** jeden krok AI potwora */
export function updateMob(m: Mob, dt: number, player: PlayerSense, walk: (gu: number, gv: number) => boolean, rng: Rng, out: MobEvent[],
  heightAt?: (gu: number, gv: number) => number, avoid?: (gu: number, gv: number) => boolean, nav?: Nav) {
  let def = mobDef(m);
  if (m.curse && m.curse > 0) { m.curse = Math.max(0, m.curse - dt); def = { ...def, dmg: Math.round(def.dmg * (1 - BALANCE.skills.curse.cut)) }; }
  if (m.darkWeak && m.darkWeak > 0) m.darkWeak = Math.max(0, m.darkWeak - dt);
  // spowolnienie: cały krok AI (ruch, zamach, odstęp ataków) idzie wolniej
  if (m.slow && m.slow > 0) { m.slow = Math.max(0, m.slow - dt); if (m.state !== 'dead') dt *= 1 - BALANCE.skills.slow.cut; }
  if (player.flying && !def.ranged && player.aggroCap !== 0) player = { ...player, aggroCap: 0 };      // balonu nie dosięgnie – traci bohatera z oczu
  const aggro = Math.min(def.aggro, player.aggroCap ?? Infinity);
  m.moving = false;
  if (m.atkT >= 0) {
    m.atkT += dt;
    // trafienie w chwili hitAt animacji (zamach golema, ugryzienie pająka) – gracz zdążył odskoczyć: pudło
    if (m.hitDue && def.hitAt != null && m.atkT >= def.hitAt) {
      m.hitDue = false;
      if (def.ranged) { if (player.alive) out.push({ type: 'shoot', mob: m, dmg: def.dmg }); }
      else if (player.alive && dist(m.pos, player.pos) <= def.range + 14) out.push({ type: 'attack', mob: m, dmg: def.dmg, ...(def.poison ? { poison: true } : {}) });
    }
    if (m.atkT > (def.atkAnim ?? ATTACK_ANIM)) { m.atkT = -1; m.hitDue = false; }
  }
  if (m.state === 'dead') {
    m.deadT += dt;
    if (m.deadT >= (def.respawn ?? RESPAWN)) {
      const keep = { variant: m.variant, order: m.order, fixed: m.fixed,
        ...(m.seatFace ? { campId: m.campId, seatFace: m.seatFace, face: [m.seatFace[0], m.seatFace[1]] as Vec, seated: true, sitT: 0, riseT: -1, detour: undefined } : {}) };
      Object.assign(m, makeMob(m.id, m.kind, m.cell, m.home, m.level), keep);
      m.slow = 0; m.decoy = undefined;
      out.push({ type: 'respawn', mob: m });
    }
    return;
  }
  if (def.burrow && m.dormant) { underground(m, def, dt, player, aggro, walk, rng, heightAt, nav); return; }
  // golem: posąg stoi; przebudzenie (animacja), potem od razu pościg
  if (m.dormant) return;
  if (m.wakeT != null && m.wakeT >= 0) {
    m.wakeT += dt;
    if (m.wakeT >= wakeTime(m.kind)) { m.wakeT = -1; m.state = 'chase'; }
    return;
  }
  // odrzut
  if (m.knock) {
    const step = Math.min(m.knock.left, 900 * dt);
    const target: Vec = [m.pos[0] + m.knock.dir[0] * step, m.pos[1] + m.knock.dir[1] * step];
    if (!walk(target[0], target[1]) || step <= 0) m.knock = null;
    else { m.pos[0] = target[0]; m.pos[1] = target[1]; m.knock.left -= step; if (m.knock.left <= 0) m.knock = null; }
    return;
  }
  if (m.dragged) return;
  if (m.frozen && m.frozen > 0) { m.frozen = Math.max(0, m.frozen - dt); return; }
  if (m.stun > 0) { m.stun = Math.max(0, m.stun - dt); return; }
  const rooted = !!m.root && m.root > 0;
  if (rooted) { m.root = Math.max(0, m.root! - dt); walk = () => false; nav = undefined; }
  m.atkCd = Math.max(0, m.atkCd - dt);
  const dp = dist(m.pos, player.pos), dh = dist(m.pos, m.home);
  // gracz na murze / skarpie: potwór na dole go nie dosięgnie
  const reachable = player.flying || player.h == null || !heightAt || Math.abs(heightAt(m.pos[0], m.pos[1]) - player.h) <= MOB_MAX_DH;

  if (m.seated) m.sitT = (m.sitT ?? 0) + dt;
  // skorpion: gdy walka ustała albo bohater odszedł, zakopuje się i dalej idzie pod piaskiem
  if (def.burrow) {
    m.upT = (m.upT ?? 0) + dt;
    if (!rooted && m.atkT < 0 && (m.state !== 'chase' || !player.alive || player.aggroCap === 0 || (m.upT > def.burrow.stay && dp > def.burrow.lose))) { bury(m); return; }
  }

  if (m.state === 'return') {
    m.hp = Math.min(def.hp, m.hp + def.hp * 0.5 * dt);
    // golem wrócił na cokół – znów posąg (następny może się obudzić)
    // bandyta wrócił do obozu – siada przy ogniu
    if (dh < 8 && m.seatFace) { m.state = 'idle'; m.hp = def.hp; m.pos = [m.home[0], m.home[1]]; m.face = [m.seatFace[0], m.seatFace[1]]; m.seated = true; m.sitT = 0; return; }
    if (dh < 8) { m.state = 'idle'; m.hp = def.hp; if (def.wake) { m.dormant = true; m.face = [0, 1]; m.pos = [m.home[0], m.home[1]]; } return; }
    m.moving = pursue(m, m.home, def.speed * 1.3 * dt, dt, walk, rng, nav);
    if (!m.path) faceTo(m, m.home);
    m.stuckT = m.moving || rooted ? 0 : (m.stuckT ?? 0) + dt;
    if (m.stuckT > (nav ? 1.5 : 0)) { m.pos[0] = m.home[0]; m.pos[1] = m.home[1]; m.stuckT = 0; m.path = undefined; }
    return;
  }
  if (m.state === 'chase') {
    if (!player.alive) { calmMob(m); return; }              // po śmierci gracza zostaje na miejscu
    if (player.aggroCap === 0) { m.state = 'return'; m.unreachT = 0; m.detour = undefined; return; }   // Kamuflaż: zgubił bohatera
    // bandyta najpierw wstaje od ogniska
    if (m.seated) { m.seated = false; m.riseT = 0; faceTo(m, player.pos); }
    if (m.riseT != null && m.riseT >= 0) { m.riseT += dt; if (m.riseT >= RISE_TIME) m.riseT = -1; return; }
    if (def.camp && dh > def.camp) { m.state = 'return'; m.unreachT = 0; m.detour = undefined; return; }   // za daleko od obozu
    if (dp > MOB_LEASH) { m.state = 'return'; m.unreachT = 0; return; }   // bohater uciekł na 15 kafli – koniec pościgu
    faceTo(m, player.pos);
    if (!reachable && dp <= def.range * 4) {
      // pod murem: nie atakuje; po chwili rezygnuje i wraca
      m.unreachT += dt;
      if (m.unreachT > MOB_GIVE_UP) { m.state = 'return'; m.unreachT = 0; }
      return;
    }
    m.unreachT = 0;
    if (m.atkT >= 0 && def.ranged) return;                   // łucznik nie rusza się w trakcie strzału
    if (dp > def.range || (def.ranged && player.sees && !player.sees(m.pos))) {
      m.moving = pursue(m, player.pos, def.speed * dt, dt, walk, rng, nav);
    } else if (m.atkCd <= 0) {
      m.atkCd = def.atkEvery;
      m.atkT = 0;
      if (def.hitAt != null) m.hitDue = true;
      else out.push({ type: 'attack', mob: m, dmg: def.dmg, ...(def.poison ? { poison: true } : {}) });
    }
    return;
  }
  // golem po walce (wraca) – nie krąży; zauważa gracza tylko jako posąg (wakeNextGolem)
  if (def.wake) { m.state = 'return'; return; }
  // bandyta siedzi przy ogniu, aż zauważy bohatera
  if (m.seatFace) { if (player.alive && dp < aggro && reachable) m.state = 'chase'; return; }
  // pająk: krąży w swoim legowisku (mniejszy promień)
  // idle: zauważa gracza albo krąży przy domu
  if (player.alive && dp < aggro && reachable && (!player.sees || player.sees(m.pos))) { m.state = 'chase'; return; }
  m.wanderT -= dt;
  if (m.wander) {
    m.moving = stepToward(m.pos, m.wander, def.speed * 0.4 * dt, walk);
    faceTo(m, m.wander);
    if (!m.moving || dist(m.pos, m.wander) < 2) m.wander = null;
  } else if (m.wanderT <= 0) {
    m.wanderT = 3 + rng() * 5;
    const a = rng() * Math.PI * 2, r = 16 + rng() * 48;
    const c = m.rest ?? m.home;
    m.wander = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
    if (avoid?.(m.wander[0], m.wander[1])) m.wander = null;   // strefa spokoju (port) – krążąc, nie wchodzi
  }
}

/**
 * Droga do celu: po prostej, a gdy ją coś zamyka – po punktach z `nav` (np. na most i przez niego). Bez `nav` albo gdy drogi
 * nie ma – krótkie obejście w bok (chaseAround). Zwraca, czy się ruszył.
 */
function pursue(m: Mob, target: Vec, step: number, dt: number, walk: (gu: number, gv: number) => boolean, rng: Rng, nav?: Nav): boolean {
  m.pathT = (m.pathT ?? 0) - dt;
  if (m.path) {
    if (m.pathT <= 0) {
      m.pathT = 0.5;
      // prosta już wolna albo cel odszedł od końca drogi – nowa decyzja
      if (clearLine(m.pos, target, walk)) m.path = undefined;
      else if (m.pathTo && dist(m.pathTo, target) > 40) { const p = nav?.(m.pos, target); if (p) { m.path = p; m.pathTo = [target[0], target[1]]; } }
    }
    while (m.path?.length && dist(m.pos, m.path[0]) < 3) m.path.shift();
    if (m.path?.length) {
      faceTo(m, m.path[0]);
      const x0 = m.pos[0], y0 = m.pos[1];
      if (stepToward(m.pos, m.path[0], step, walk) && Math.hypot(m.pos[0] - x0, m.pos[1] - y0) > step * 0.2) return true;
    }
    m.path = undefined;
  }
  const dx = target[0] - m.pos[0], dy = target[1] - m.pos[1], l = Math.hypot(dx, dy) || 1, x0 = m.pos[0], y0 = m.pos[1];
  if (nav && !m.detour) {
    const moved = stepToward(m.pos, target, step, walk);
    if (moved && (m.pos[0] - x0) * dx + (m.pos[1] - y0) * dy > 0.6 * step * l) return true;
    if (m.pathT > 0) return moved;                          // droga niedawno nieznaleziona – na razie ślizg
    const p = nav([m.pos[0], m.pos[1]], target);
    if (p === undefined) return moved;                      // kolej innego potwora
    m.pathT = p ? 0.5 : 1.2;
    if (p?.length) { m.path = p; m.pathTo = [target[0], target[1]]; return true; }
    return moved;
  }
  return chaseAround(m, target, step, dt, walk, rng);
}

/** obejście bez wyszukiwania drogi: gdy droga na wprost zamknięta, przez chwilę idzie w bok */
function chaseAround(m: Mob, target: Vec, step: number, dt: number, walk: (gu: number, gv: number) => boolean, rng: Rng): boolean {
  if (m.detour) {
    m.detour.t -= dt;
    const d = m.detour.dir, ok = stepToward(m.pos, [m.pos[0] + d[0] * 40, m.pos[1] + d[1] * 40], step, walk);
    if (!ok || m.detour.t <= 0) m.detour = undefined;
    if (ok) return true;
  }
  const dx = target[0] - m.pos[0], dy = target[1] - m.pos[1], l = Math.hypot(dx, dy) || 1;
  const x0 = m.pos[0], y0 = m.pos[1];
  if (stepToward(m.pos, target, step, walk)) {
    // ślizg wzdłuż ściany bez zbliżania się do celu (drganie w miejscu) – też obejście
    if ((m.pos[0] - x0) * dx + (m.pos[1] - y0) * dy > 0.2 * step * l) return true;
  }
  const s = rng() < 0.5 ? 1 : -1;
  m.detour = { dir: [(-dy / l) * s, (dx / l) * s], t: 0.6 + rng() * 0.8 };
  return false;
}

function faceTo(m: Mob, t: Vec) {
  const du = t[0] - m.pos[0], dv = t[1] - m.pos[1];
  if (Math.hypot(du, dv) > 0.5) m.face = [du, dv];
}

/** leczenie szamanów: każdy co shamanHeal.every s leczy najciężej rannego goblina w pobliżu o pct jego maks. zdrowia */
export function shamanHeals(goblins: Mob[], dt: number, out: MobEvent[]) {
  const H = BALANCE.shamanHeal;
  for (const s of goblins) {
    if (!mobDef(s).heals || s.state === 'dead') continue;
    s.healCd = Math.max(0, (s.healCd ?? 0) - dt);
    if (s.healCd > 0 || s.atkT >= 0 || s.stun > 0 || s.knock) continue;
    let best: Mob | null = null, low = 1;
    for (const g of goblins) {
      if (g === s || g.state === 'dead' || dist(g.pos, s.pos) > H.radius) continue;
      const k = g.hp / mobDef(g).hp;
      if (k < low) { low = k; best = g; }
    }
    if (!best) continue;
    const max = mobDef(best).hp, amount = Math.min(max - best.hp, Math.round(max * H.pct));
    best.hp += amount;
    // ten sam gest co kula ognia, ale bez pocisku
    s.healCd = H.every; s.atkT = 0; s.hitDue = false; s.atkCd = Math.max(s.atkCd, mobDef(s).atkAnim ?? 0);
    faceTo(s, best.pos);
    out.push({ type: 'heal', mob: s, target: best, amount });
  }
}

/** wampir po udanym trafieniu odzyskuje część zdrowia; zwraca ile */
export function leech(m: Mob): number {
  const d = mobDef(m);
  if (!d.leech || m.state === 'dead') return 0;
  const n = Math.min(d.hp - m.hp, Math.round(d.hp * d.leech));
  m.hp += n;
  return n;
}

/** uspokojenie po śmierci gracza: koniec pościgu, pełne zdrowie, potwór zostaje tam, gdzie stoi (bez powrotu i teleportu) */
export function calmMob(m: Mob) {
  if (MOBS[m.kind].burrow && m.state !== 'dead') { if (!m.dormant) bury(m); if (m.state === 'chase') m.state = 'return'; m.heroDmg = 0; return; }   // skorpion wraca pod piaskiem
  if (MOBS[m.kind].wake && m.state !== 'dead') { m.state = 'return'; m.atkT = -1; m.hitDue = false; m.wakeT = -1; return; }   // golem wraca na cokół
  if (m.seatFace && m.state === 'chase') { m.state = 'return'; m.atkT = -1; m.hitDue = false; m.unreachT = 0; m.heroDmg = 0; m.riseT = -1; m.seated = false; m.detour = undefined; return; }   // bandyta wraca do ognia
  if (m.seatFace) return;
  if (m.state !== 'chase' && m.state !== 'return') return;
  m.state = 'idle'; m.hp = mobDef(m).hp; m.atkT = -1; m.unreachT = 0; m.heroDmg = 0;
  m.rest = [m.pos[0], m.pos[1]]; m.wander = null; m.wanderT = 4;
}

/** Firebolt: obrażenia trafienia (podstawa + premia od ognia) */
/** nieumarli – Leczenie zadaje im obrażenia */
export const isUndead = (k: MobKind) => k === 'skeleton' || k === 'zombie' || k === 'vampire' || k === 'wraith';
/** siła Leczenia uzdrowiciela */
/** rośnie też z poziomem – jak zdrowie postaci */
export const healAmount = (ene: number, level = 1) => Math.round(BALANCE.heal.base * (1 + BALANCE.heal.perInt * Math.max(0, ene - BALANCE.heal.fromInt)) * (1 + BALANCE.heal.levelMul * levelCurve(level, BALANCE.hp.pow)));

/** teleport czarodzieja: +2% odległości za każde 10 Inteligencji, od 20 (20 → +2%, 30 → +4%…) */
export const teleportDist = (int: number) => {
  const T = BALANCE.teleport, steps = int >= T.fromInt ? Math.floor((int - T.fromInt) / 10) + 1 : 0;
  return Math.round(T.dist * (1 + T.perTenInt * steps));
};
/** doświadczenie za potwora wg części jego zdrowia zbitej przez gracza (dobity przez strażnika – też) */
export const expShare = (exp: number, heroDmg: number, maxHp: number) => Math.round(exp * Math.min(1, Math.max(0, heroDmg) / maxHp));

/** małe potwory (Trzęsienie ziemi je przewraca) */
export const isSmall = (k: MobKind) => MOBS[k].size === 'small' && !MOBS[k].flying;
/** ciężkie potwory (golem) – łańcuch ich nie przyciągnie */
export const isHeavy = (k: MobKind) => MOBS[k].size === 'heavy';
/** zasięg Firebolta (teksele): 8 kafli, +1 kafel za każde kolejne 15 Inteligencji ponad 25 */
export const fireboltRange = (int: number) => {
  const F = BALANCE.firebolt;
  return (F.range + Math.floor(Math.max(0, int - F.rangeFromInt) / F.rangeStepInt)) * TILE;
};

/** Firebolt: Inteligencja × 1,5 + 50% od ognia; potem pali – trzecia część Inteligencji na sekundę */
export const fireboltDamage = (int: number) => Math.round(int * BALANCE.firebolt.intMul * (1 + BALANCE.firebolt.fireBonus));
export const burnDps = (int: number) => Math.max(1, Math.round(int * BALANCE.firebolt.burnInt));
/** meteor: każdy punkt Zręczności ponad castDex.fromDex skraca rzucanie o dexPct (proporcjonalnie), najkrócej castMin s */
export const meteorCast = (dex: number) => { const M = BALANCE.skills.meteor; return Math.max(M.castMin, M.cast / (1 + M.dexPct * Math.max(0, dex - BALANCE.castDex.fromDex))); };
export const fireboltCast = (dex: number) => Math.max(BALANCE.firebolt.castMin, BALANCE.firebolt.castTime - castCut(dex));
/** Ściana ognia: czas stania i rzucania */
export const firewallTime = (int: number) => { const F = BALANCE.skills.firewall; return Math.min(F.maxTime, F.time + F.timePerInt * Math.max(0, int - F.fromInt)); };
export const firewallCast = (dex: number) => { const F = BALANCE.skills.firewall; return dexTime(F.cast, dex, F.atDex, F.perDex, 0.5); };
/** zamrożenie Lodową strzałą: 10 s, przy odporności na wodę 50% – 2 s */
export const freezeTime = (waterResist: number) => { const I = BALANCE.skills.icearrow; return Math.max(0, I.freeze - I.freezePerResist * Math.max(0, waterResist)); };
/** Ostrze cieni: 150% obrażeń + 10 za każde pełne 5 Siły */
export const shadowBladeDamage = (dmg: number, str: number) => { const B = BALANCE.skills.shadowblade; return Math.round(dmg * B.mult) + Math.floor(str / B.strStep) * B.strBonus; };
/** szał orka: poniżej 30% zdrowia */
export const orcRage = (race: Race, hp: number, hpMax: number) => race === 'orc' && hp > 0 && hp <= hpMax * BALANCE.races.orcRage.hp;
/** szansa (%) na trafienie krytyczne ze Szczęścia */
export const critChance = (luck: number) => Math.min(BALANCE.crit.max, Math.round(luck * BALANCE.crit.perLuck * 10) / 10);

/** obrona wojownika (parowanie mieczem): 30% + 3% za każde pełne 10 Zręczności; nie działa na magię */
export const PARRY_CD = BALANCE.parry.cooldown;
export const parryChance = (dex: number) => Math.min(BALANCE.parry.max, BALANCE.parry.base + BALANCE.parry.perTen * Math.floor(dex / 10));
export const canParry = (t: DmgType = 'slash') => t !== 'magic' && t !== 'fire';

/** zaczepienie potwora (np. trafiony z dystansu) */
export function provoke(m: Mob) { if (m.state === 'idle' && !m.dormant) m.state = 'chase'; }

/** zadanie obrażeń potworowi; zwraca czy zginął */
export function damageMob(m: Mob, dmg: number): boolean {
  if (m.state === 'dead' || m.dormant) return false;           // posąg golema – nietykalny
  m.hp -= dmg;
  provoke(m);
  if (m.hp <= 0) {
    m.hp = 0; m.state = 'dead'; m.deadT = 0; m.knock = null; m.stun = 0; m.atkT = -1; m.burn = 0; m.root = 0; m.frozen = 0; m.curse = 0; m.darkWeak = 0; m.dragged = false; m.hitDue = false; m.wakeT = -1;
    return true;
  }
  return false;
}

// ------------------------------------------------------------------ gracz: obrażenia, umiejętności, exp
export interface Weapon { name: string; min: number; max: number; /** broń obuchowa (maczuga) */ blunt?: boolean; /** zasięg wręcz w kaflach */ reach?: number; /** pięści (bez broni) – obrażenia tylko z Siły */ fists?: boolean }
export const START_WEAPON: Record<ClassId, Weapon> = {
  warrior: { name: 'Short Sword', min: 10, max: 10 },
  hunter: { name: 'Short Bow', min: 10, max: 10 },
  wizard: { name: 'Apprentice Staff', min: 10, max: 10 },
  healer: { name: 'Iron Mace', min: 10, max: 10, blunt: true },
  darkknight: { name: 'Short Sword', min: 10, max: 10 },
  paladin: { name: 'Short Sword', min: 10, max: 10 },
  champion: { name: 'Iron Knuckles', min: 10, max: 10, blunt: true },
  assassin: { name: 'Dagger', min: 10, max: 10 },
  halfgiant: { name: 'Stone Maul', min: 12, max: 12, blunt: true },
  bard: { name: 'Light Crossbow', min: 10, max: 10 },
  shaman: { name: 'Apprentice Staff', min: 10, max: 10 },
  necromancer: { name: 'Bone Wand', min: 10, max: 10 },
  druid: { name: 'Apprentice Staff', min: 10, max: 10 },
};

/** atrybut obrażeń: bez broni (pięści) każda klasa bije Siłą; z bronią – Siła (wojownik, uzdrowiciel – wręcz), Zręczność (łowca – łuk),
 *  Energia (czarodziej – magia); mnożnik atrybutu z BALANCE.attrDamage */
const dmgBonus = (cls: ClassId, a: Attributes, w?: Weapon) => {
  const k = BALANCE.attrDamage;
  const c = kitOf(cls), v = w?.fists || c === 'warrior' || c === 'healer' || c === 'darkknight' ? a.str * k.melee : c === 'hunter' ? a.dex * k.ranged : a.ene * k.magic;
  return Math.floor(v);
};

/** obrażenia jednego ciosu/strzału/pocisku: broń + Siła (wręcz), + Zręczność (łuk), + Energia/2 (magia) */
export function playerDamage(cls: ClassId, a: Attributes, w: Weapon, rng: Rng): number {
  const base = w.min + Math.floor(rng() * (w.max - w.min + 1));
  return base + dmgBonus(cls, a, w);
}

export const damageRange = (cls: ClassId, a: Attributes, w: Weapon): [number, number] => {
  const b = dmgBonus(cls, a, w);
  return [w.min + b, w.max + b];
};

/** Tarcza magii: czas działania i część pochłanianych obrażeń */
export const MAGIC_SHIELD_TIME = 30;
export const MAGIC_SHIELD_ABSORB = 0.5;
/** obrażenia po Tarczy magii (pochłania połowę, co najmniej 1 zostaje) */
export const afterShield = (dmg: number, absorb: number = MAGIC_SHIELD_ABSORB) => Math.max(1, Math.round(dmg * (1 - absorb)));

/** obrażenia po pancerzu: dmg × 100 / (100 + pancerz) */
export const afterArmor = (dmg: number, armor: number) => Math.max(1, Math.round((dmg * 100) / (100 + armor)));

export type { SkillDef, SkillId } from '../data/skills';
/** umiejętności czynne postaci (klasa i rasa) w kolejności drzewka – także jeszcze niepoznane; startowa pierwsza */
export const skillsOf = (cls: ClassId, race: Race = 'human'): SkillDef[] =>
  treeOf(cls, race).filter((n) => n.id in SKILL_DEFS).map((n) => SKILL_DEFS[n.id as SkillId]);
/** minotaur-wojownik: topór, szarża, Rotatoro */
export const isMinoWarrior = (cls: ClassId, race: Race | undefined) => race === 'minotaur' && cls === 'warrior';

export interface Progress { level: number; exp: number }


/** dodanie doświadczenia; zwraca liczbę awansów (na maks. poziomie exp się nie nalicza) */
export function gainExp(p: Progress, amount: number): number {
  if (p.level >= MAX_LEVEL) { p.exp = 0; return 0; }
  p.exp += amount;
  let ups = 0;
  while (p.level < MAX_LEVEL && p.exp >= EXP_TO_NEXT[p.level]) {
    p.exp -= EXP_TO_NEXT[p.level];
    p.level++;
    ups++;
  }
  if (p.level >= MAX_LEVEL) p.exp = 0;
  return ups;
}

/** kara za śmierć: 10% złota */
export const deathPenalty = (gold: number) => Math.floor(gold * 0.1);

// ------------------------------------------------------------------ rozmieszczenie potworów
/** udział typów potworów wg biomu komórki */
export const BIOME_MOBS: Record<string, Partial<Record<MobKind, number>>> = {
  meadow: { wolf: 0.85, skeleton: 0.15 },
  forest: { wolf: 0.75, skeleton: 0.25 },
  hills: { wolf: 0.6, skeleton: 0.4 },
  greenhills: { butterfly: 0.4, wolf: 0.45, skeleton: 0.15 },
  river: { wolf: 0.7, skeleton: 0.2, zombie: 0.1 },
  ruins: { skeleton: 0.7, zombie: 0.3 },
  darkforest: { zombie: 0.5, skeleton: 0.3, wolf: 0.2 },
  cemetery: { zombie: 1 },
  crags: { skeleton: 0.5, zombie: 0.5 },
  desert: { scorpion: 0.75, worm: 0.25 },
};

export function pickKind(biome: string, r: number): MobKind | null {
  const w = BIOME_MOBS[biome];
  if (!w) return null;
  let acc = 0;
  for (const [k, p] of Object.entries(w) as [MobKind, number][]) { acc += p; if (r < acc) return k; }
  return (Object.keys(w)[0] as MobKind) ?? null;
}

/** punkty startu: losowe przechodnie miejsca w komórce, z odstępami, z dala od krawędzi */
export function spawnPoints(size: number, count: number, walk: (u: number, v: number) => boolean, rng: Rng, minDist = 56, inset = 48): Vec[] {
  const pts: Vec[] = [];
  for (let tries = 0; tries < count * 60 && pts.length < count; tries++) {
    const p: Vec = [inset + rng() * (size - 2 * inset), inset + rng() * (size - 2 * inset)];
    if (!walk(p[0], p[1]) || !walk(p[0] + 12, p[1]) || !walk(p[0] - 12, p[1]) || !walk(p[0], p[1] + 12) || !walk(p[0], p[1] - 12)) continue;
    if (pts.some((q) => dist(p, q) < minDist)) continue;
    pts.push(p);
  }
  return pts;
}

/** deterministyczny generator liczb losowych (mulberry32) */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** odporności rasy w % (okno ekwipunku); potwory na razie ranią fizycznie, więc liczą się dopiero przy czarach przeciw graczom */
export function raceResist(race: Race): Record<'fire' | 'air' | 'earth' | 'water' | 'poison' | 'dark', number> {
  const r = (BALANCE.races.resist as Partial<Record<Race, Partial<Record<string, number>>>>)[race] ?? {}, v = (k: string) => Math.round((r[k] ?? 0) * 100);
  return { fire: v('fire'), air: v('air'), earth: v('earth'), water: v('water'), poison: v('poison'), dark: v('dark') };
}
