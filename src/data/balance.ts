// Wartości do strojenia (balans) w jednym miejscu – zmiana tu nie wymaga ruszania logiki (docs/PLAN_PROTOTYPU.md).
// Jednostki: odległości w tekselach świata (kafel = 32), czas w sekundach, szanse 0–1.

export const BALANCE = {
  /** potwory: HP, obrażenia, doświadczenie, prędkość (teksele/s), zasięg zauważenia, odstęp ataków, zasięg ataku */
  mobs: {
    wolf: { name: 'Wolf', size: 'small', hp: 104, dmg: 30, exp: 50, speed: 66, aggro: 192, atkEvery: 1.2, range: 26 },
    skeleton: { name: 'Skeleton', hp: 130, dmg: 50, exp: 200, speed: 31, aggro: 160, atkEvery: 1.8, range: 28 },
    zombie: { name: 'Zombie', hp: 300, dmg: 140, exp: 400, speed: 21, aggro: 128, atkEvery: 2.2, range: 28 },
    /** pająki Spider Hollows (3 rodzaje wyglądu, te same statystyki): ugryzienie zatruwa (poison); atak – animacja atkAnim s,
     *  obrażenia w chwili ugryzienia hitAt s; odradzają się w swoim legowisku (fixed) */
    spider: { name: 'Spider', hp: 200, dmg: 60, exp: 350, speed: 58, aggro: 176, atkEvery: 1.6, range: 30, atkAnim: 0.72, hitAt: 0.34, poison: true },
    /** golem z posągu Przesmyku Cieni: bardzo wolny, pancerz def (obrażenia × 100 / (100 + def)), budzi się, gdy bohater
     *  podejdzie na wake tekseli (5 kafli) – po kolei, jeden naraz; zamach oburącz (pięści w ziemi po hitAt s); odrodzenie
     *  po respawn s (składa się z gruzu w posąg) */
    golem: { name: 'Stone Golem', hp: 500, dmg: 100, exp: 900, speed: 14, aggro: 160, atkEvery: 2.6, range: 40, def: 50,
      atkAnim: 1.08, hitAt: 0.54, respawn: 150, wake: 160 },
    /** bandyta z obozu (maczuga): siedzi przy ogniu, zauważa z 8 kafli, odchodzi od obozu najwyżej na camp tekseli (20 kafli),
     *  potem wraca do ognia; odradza się w obozie po 3 min. Łucznik – te same wartości z poprawkami banditArcher */
    bandit: { name: 'Bandit', hp: 150, dmg: 35, exp: 300, speed: 52, aggro: 256, atkEvery: 1.7, range: 30, def: 5,
      atkAnim: 0.77, hitAt: 0.29, respawn: 180, camp: 640 },
  },
  /** bandyta-łucznik: staje w zasięgu range i strzela (strzała wylatuje po hitAt s, leci arrowSpeed tekseli/s) */
  banditArcher: { name: 'Bandit Archer', range: 190, atkEvery: 2.2, atkAnim: 0.86, hitAt: 0.58, ranged: true },
  banditArrowSpeed: 320,
  /** łup z bandyty: szansa na każdy materiał osobno (Szczęście zwiększa jak przy przedmiotach) */
  banditLoot: { rope: 0.3, canvas: 0.3, tar: 0.25, iron_bar: 0.25, wicker: 0.25, oil: 0.2 },
  /** odporność potworów na rodzaj obrażeń (0.3 = −30%): szkielet – strzały i broń obuchowa (maczuga) */
  mobResist: { skeleton: { arrow: 0.3, blunt: 0.3 }, golem: { fire: 0.5, arrow: 0.5 } } as Partial<Record<'wolf' | 'skeleton' | 'zombie' | 'spider' | 'golem' | 'bandit', Partial<Record<'slash' | 'blunt' | 'arrow' | 'magic' | 'fire' | 'earth', number>>>>,
  mobsPerCell: 20,
  respawn: 30,
  /** potwór nie atakuje gracza, gdy różnica wysokości terenu jest większa (mur ma 120) */
  mobMaxHeightDiff: 30,
  /** po tylu sekundach pościgu za nieosiągalnym graczem potwór wraca */
  mobGiveUp: 3,

  /** potwór przestaje gonić, gdy bohater ucieknie na tyle tekseli (15 kafli) – wraca do domu */
  mobLeash: 480,

  /** walka gracza: odstęp czarów / umiejętności (s) */
  playerAttackEvery: 1.0,
  /** szybkość ataku łukiem i bronią ręczną: przy 10 Zręczności 1 atak na 3 s, każdy kolejny punkt −0,025 s (min. 0,5 s) */
  attackSpeed: { base: 3, atDex: 10, perDex: 0.025, min: 0.5 },
  /** rzucanie czarów: każde pełne 10 Zręczności ponad 10 skraca czas o 0,5 s (do min. 25% czasu) */
  castDex: { fromDex: 10, perTen: 0.5, minPart: 0.25 },
  meleeRange: 34,
  /** zasięg broni wręcz w kaflach (1 kafel = 32 teksele): krótki miecz 1, długi miecz 2, topór 1, długi topór 2, włócznia 3; pięści i maczuga 1 */
  reach: { fists: 1, shortsword: 1, longsword: 2, axe: 1, longaxe: 2, spear: 3, mace: 1 },
  /** cios wręcz trafia do 3 potworów przy bohaterze; obrażenia dzielone losowo (razem 100%) */
  cleaveTargets: 3,
  /** odnowienie skoku (s) */
  jumpCooldown: 5,
  bowRange: 180,
  /** zasięg laski czarodzieja (teksele), +1 kafel za 10 Energii ponad 25 */
  staffRange: 208,                 // 160 × 1,3 – zasięg czarów o 30% większy
  knockback: 320,
  stunTime: 3,
  /** uzdrowiciel: Leczenie (HP = base × (1 + 2% za każdy punkt Inteligencji ponad 20); nieumarli – tyle samo obrażeń), Błogosławieństwo siły (+10% Siły) */
  heal: { base: 30, perInt: 0.02, fromInt: 20, mana: 15, cooldown: 3 },
  bless: { pct: 0.1, time: 60, mana: 20, cooldown: 60 },
  /** Trzęsienie ziemi czarodzieja: 1 s rzucania, 3 kafle wokół, powala małe potwory na 2 s, 10 obrażeń od ziemi każdemu */
  quake: { mana: 40, castTime: 1, radius: 96, stun: 2, dmg: 10, cooldown: 10 },
  /** Firebolt czarodzieja: rzucanie 4 s (stoi w miejscu), 30 obrażeń + 50% od ognia, podpalenie 3 s po 10 obrażeń ogniem na sekundę */
  firebolt: { range: 8, rangeStepInt: 15, rangeFromInt: 25, castTime: 4, dmg: 50, fireBonus: 0.5, burnTime: 3, burnDps: 10, mana: 25, cooldown: 5 },
  /** szybki teleport czarodzieja (zamiast uniku): odległość (teksele), odnowienie (s) */
  teleport: { dist: 96, cooldown: 10, perTenInt: 0.02, fromInt: 20 },
  /** trafienie krytyczne: szansa % = Szczęście × perLuck (maks. max), obrażenia × mult */
  crit: { perLuck: 0.5, max: 50, mult: 1.5 },
  /** obrona wojownika: szansa % = base + perTen za każde 10 Zręczności (max), raz na cooldown s */
  parry: { base: 30, perTen: 3, max: 95, cooldown: 5 },
  dash: { dist: 64, time: 0.18, cooldown: 10, iframes: 0.35 },
  /** przewrót wojownika (człowiek, elf, krasnolud – kółko myszy): toczy się o dist tekseli w time s, bez obrażeń przez iframes */
  roll: { dist: 80, time: 0.5, cooldown: 8, iframes: 0.45 },
  /** szarża minotaura (zamiast uniku): rozbieg (s), bieg do dist tekseli z prędkością speed, trafiony potwór – 100% obrażeń i powalenie na stun s */
  charge: { windup: 0.2, dist: 128, speed: 300, stun: 2, cooldown: 10, hitDist: 20 },
  /** Rotatoro minotaura: obrót z toporem – mult obrażeń wszystkim potworom w promieniu radius tekseli (2 kafle) */
  rotatoro: { mana: 50, cooldown: 10, radius: 64, mult: 1.5 },
  /** regeneracja w siadzie: zdrowie i mana +20% maksimum na minutę (ponad zwykłą regenerację) */
  sitRegenPerMin: 0.2,
  vitRegenPerMin: 30,
  startArrows: 200,

  /** postać */
  startPoints: 10,
  pointsPerLevel: 5,
  /** obrażenia gracza = broń + atrybut × mnożnik: wręcz (i pięści) Siła, na odległość (łuk) Zręczność, magia Energia */
  attrDamage: { melee: 1, ranged: 1, magic: 0.5 },
  maxLevel: 100,
  /** exp potrzebny na poziomie L, żeby awansować (indeks = poziom; po awansie licznik od zera).
   *  Poziomy 1–5 ustalone ręcznie, dalej ≈ 3500·(L/5)^1,6·1,01^(L−5), zaokrąglone, przyrosty niemalejące. */
  expToNext: [
    0,
    400, 1000, 1600, 2500, 3500, 4700, 6100, 7600, 9300, 11000,  // 1–10
    13000, 15000, 17500, 20000, 22500, 25000, 28000, 31000, 34000, 37500,  // 11–20
    41000, 44500, 48000, 52000, 56000, 60500, 65000, 69500, 74000, 79000,  // 21–30
    84000, 89500, 95000, 101000, 107000, 113000, 119000, 125000, 131000, 138000,  // 31–40
    145000, 152000, 160000, 168000, 176000, 184000, 192000, 200000, 209000, 218000,  // 41–50
    227000, 237000, 247000, 257000, 267000, 277000, 288000, 299000, 311000, 323000,  // 51–60
    335000, 347000, 359000, 372000, 385000, 399000, 413000, 427000, 441000, 456000,  // 61–70
    471000, 486000, 502000, 518000, 535000, 552000, 569000, 587000, 605000, 623000,  // 71–80
    642000, 662000, 682000, 702000, 722000, 743000, 764000, 786000, 809000, 832000,  // 81–90
    855000, 878000, 903000, 928000, 953000, 979000, 1005000, 1032000, 1059000,  // 91–99
  ],

  /** łup */
  goldMax: 20,
  potionPct: 0.15,
  hpPotChance: 0.2,
  mpPotChance: 0.15,
  itemChance: { wolf: 0.02, skeleton: 0.04, zombie: 0.06, spider: 0.06, golem: 0.25, bandit: 0.06 },
  /** trucizna pająka: obrażenia co sekundę przez time s (kolejne ugryzienie odnawia czas) */
  poison: { dps: 6, time: 6 },
  /** Szczęście: +2% złota i szansy na przedmiot za punkt */
  luckPerPoint: 0.02,

  /** sklep */
  sellRate: 0.25,
  potionValue: 20,
  arrowPack: 100,
  prices: { arrows: 10, boots1: 50, boots2: 250, axe: 60, rod: 40, rod2: 800, rod3: 5000, axe2: 800, axe3: 5000, pick: 150, pick2: 800, pick3: 5000 },
  /** port (kapitan Borro): smoła i liny */
  port: { tar: 15, rope: 8 },
  /** rzemiosło (łowienie, ścinanie): PD do nauki poziomów 2–10 (indeks = poziom − 1), opłata u trenera = poziom × feePerLevel,
   *  PD za czynność; minigierka: zielone pole od arcMin° (poziom 1) do arcMax° (poziom 10), obrót znacznika (s), maks. obrotów */
  crafting: { exp: [0, 300, 800, 1800, 3300, 5000, 7500, 10000, 15000, 30000], feePerLevel: 1000, expPerAction: 10, greenExpMul: 3, arcMin: 24, arcMax: 100, spin: 1.1, spins: 3 },
  /** straganiarka na targu: ceny jedzenia i kwiatów */
  market: { apple: 3, potato: 2, fish: 10, bread: 4, flowers: 6, bottle: 5 },
  /** łowienie ryb wędką: czas (s), szansa % = base + perLuck × (Szczęście − fromLuck), min / max; łowisko w zasięgu range tekseli */
  fishing: { time: 6, base: 20, perLuck: 1, fromLuck: 5, min: 5, max: 95, range: 130,
    /** trafiona minigierka: +10 pkt % do szansy złowienia */
    greenBonus: 10,
    /** który gatunek: poziom ryby t ≤ poziom łowiska, waga poziomu = q^(t−1) – każdy wyższy poziom rzadszy;
     *  q = rare + rarePerLuck × (Szczęście − 5), od rareMin do rareMax (Szczęście → częściej rzadkie ryby) */
    rare: 0.6, rarePerLuck: 0.005, rareMin: 0.5, rareMax: 0.75,
    /** w obrębie poziomu: waga gatunku = (najtańszy / cena)^valuePow – droższy gatunek rzadszy */
    valuePow: 0.7 },
  /** jedzenie: +HP; ryba także +3 Siły i +3 Witalności na 60 s */
  food: { fish: { hp: 20, str: 3, vit: 3, time: 60 }, apple: { hp: 10 }, bread: { hp: 15 }, potato: { hp: 8 } } as Record<string, { hp: number; str?: number; vit?: number; time?: number }>,
  /** ścinanie drzew: czas (s), odrost (s), szansa na soczewicę */
  chopTime: 10, treeRespawn: 60, lentilChance: 0.25,
  /** górnictwo: czas wydobycia (s), złóż naraz wokół Stilden, co ile sekund pojawia się nowe, ile rud (1/2/3) z jakim
   *  prawdopodobieństwem; wytop: rudy na sztabę, czas (s) */
  /** łódź: wytrzymałość klasy Solid (×durability klasy), rozkładanie, obniżenie siedzącej postaci na ławce (px) */
  /** łódź: unpack – rozwijanie zwoju (s), hold – przytrzymanie F przy wsiadaniu / wysiadaniu (s) */
  boat: { hp: 200, unpack: 10, hold: 3, seatDrop: 14, speed: 1 },
  mining: { time: 8, deposits: 28, respawn: 120, yield: [0.5, 0.4, 0.1], orePerBar: 4, smeltTime: 3 },
  /** kowalstwo (minigierka uderzeń): punkty za strefę, szerokości stref (stopnie) przy pełnym żarze, obrót suwaka (s),
   *  przyspieszenie po PERFECT, chłodzenie żaru na uderzenie, rozgrzanie (R, s), progi jakości (% punktów),
   *  gwoździe: 1 sztaba → 50 (MASTERWORK 60) */
  smithing: { pts: { perfect: 12, good: 8, weak: 3, miss: 0 }, zones: { perfect: 14, good: 46, weak: 90 }, spin: 1.6, speedUp: 0.08, maxSpeed: 2,
    cool: 0.09, minHeat: 0.35, reheat: 2, grades: { masterwork: 90, fine: 75, common: 50 }, nails: 50, nailsMaster: 60 },
  /** kwiaty w donicach odrastają po tylu sekundach */
  flowerRegrow: 20,
  /** quest „The Stone Face” (src/logic/stoneface.ts): handel u Ellie (tytoń fajkowy, lutnia), nagrody (paczka tytoniu dla Amary,
   *  uleczenie woźnicy), zbieractwo: muchomorów naraz na cmentarzysku i co ile s nowy, odrost jagód na krzaku (s) */
  stoneface: { tobacco: 30, lute: 500, parcelGold: 40, parcelExp: 100, cureGold: 150, cureExp: 300, toadMax: 3, toadRespawn: 60, berryRegrow: 60 },
} as const;
