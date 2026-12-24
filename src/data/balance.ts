// Wartości do strojenia (balans) w jednym miejscu – zmiana tu nie wymaga ruszania logiki (docs/PLAN_PROTOTYPU.md).
// Jednostki: odległości w tekselach świata (kafel = 32), czas w sekundach, szanse 0–1.

export const BALANCE = {
  /** potwory: HP, obrażenia, doświadczenie, prędkość (teksele/s), zasięg zauważenia, odstęp ataków, zasięg ataku */
  mobs: {
    wolf: { name: 'Wolf', level: 2, size: 'small', hp: 104, dmg: 30, exp: 50, speed: 66, aggro: 192, atkEvery: 1.2, range: 26 },
    skeleton: { name: 'Skeleton', level: 5, size: 'small', hp: 130, dmg: 50, exp: 200, speed: 31, aggro: 160, atkEvery: 1.8, range: 28 },
    zombie: { name: 'Zombie', level: 12, size: 'small', hp: 300, dmg: 140, exp: 400, speed: 21, aggro: 128, atkEvery: 2.2, range: 28 },
    /** pająki Spider Hollows (3 rodzaje wyglądu, te same statystyki): ugryzienie zatruwa (poison); atak – animacja atkAnim s,
     *  obrażenia w chwili ugryzienia hitAt s; odradzają się w swoim legowisku (fixed) */
    spider: { name: 'Spider', level: 22, hp: 200, dmg: 60, exp: 350, speed: 58, aggro: 176, atkEvery: 1.6, range: 30, atkAnim: 0.72, hitAt: 0.34, poison: true },
    /** golem z posągu Przesmyku Cieni: bardzo wolny, pancerz def (obrażenia × 100 / (100 + def)), budzi się, gdy bohater
     *  podejdzie na wake tekseli (5 kafli) – po kolei, jeden naraz; zamach oburącz (pięści w ziemi po hitAt s); odrodzenie
     *  po respawn s (składa się z gruzu w posąg) */
    golem: { name: 'Stone Golem', level: 30, size: 'heavy', hp: 500, dmg: 100, exp: 900, speed: 14, aggro: 160, atkEvery: 2.6, range: 40, def: 50,
      atkAnim: 1.08, hitAt: 0.54, respawn: 150, wake: 160 },
    /** bandyta z obozu (maczuga): siedzi przy ogniu, zauważa z 8 kafli, odchodzi od obozu najwyżej na camp tekseli (20 kafli),
     *  potem wraca do ognia; odradza się w obozie po 3 min. Łucznik – te same wartości z poprawkami banditArcher */
    bandit: { name: 'Bandit', level: 10, hp: 300, dmg: 70, exp: 300, speed: 52, aggro: 256, atkEvery: 1.7, range: 30, def: 5,
      atkAnim: 0.77, hitAt: 0.29, respawn: 180, camp: 640 },
    /** podziemia. Odstęp ataków ze Zwinności jak u bohatera (attackInterval): nietoperz 80 → 1,25 s, kusznik 50 → 2 s, wojownik 40 → 2,25 s.
     *  Wampir: każde trafienie przywraca mu leech maksymalnego zdrowia; upiór: każde trafienie zabiera manaDrain maksymalnej many */
    vampire: { name: 'Vampire', level: 30, hp: 1000, dmg: 150, exp: 1500, speed: 74, aggro: 208, atkEvery: 1.8, range: 32, def: 30,
      atkAnim: 0.54, hitAt: 0.2, respawn: 300, leech: 0.05 },
    wraith: { name: 'Wraith', level: 25, hp: 500, dmg: 100, exp: 700, speed: 48, aggro: 192, atkEvery: 1.9, range: 34, def: 0,
      atkAnim: 0.74, hitAt: 0.36, respawn: 150, manaDrain: 0.1 },
    bat: { name: 'Cave Bat', level: 8, size: 'small', flying: true, hp: 100, dmg: 30, fixedDmg: true, exp: 100, speed: 128, aggro: 224, atkEvery: 1.25, range: 26, def: 0,
      atkAnim: 0.4, hitAt: 0.2, respawn: 90 },
    /** motyl z łąk pod Tornemią: niegroźny, ale prawie nieuchwytny (agi 300); zawsze 1 pkt życia; łup – butterflyLoot */
    butterfly: { name: 'Meadow Butterfly', level: 7, size: 'small', flying: true, hp: 1, fixedHp: true, agi: 300, dmg: 0, fixedDmg: true, exp: 15, speed: 34, aggro: 0, atkEvery: 9, range: 0, def: 0, respawn: 60 },
    goblin: { name: 'Goblin Warrior', level: 15, hp: 250, dmg: 40, exp: 350, speed: 60, aggro: 208, atkEvery: 2.25, range: 28, def: 30,
      atkAnim: 0.54, hitAt: 0.16, respawn: 150 },
    goblin_sniper: { name: 'Goblin Sniper', level: 15, hp: 180, dmg: 70, exp: 300, speed: 50, aggro: 256, atkEvery: 2, range: 200, def: 20,
      atkAnim: 0.73, hitAt: 0.25, respawn: 150, ranged: true, missile: 'bolt' },
    goblin_shaman: { name: 'Goblin Shaman', level: 15, hp: 150, dmg: 50, exp: 300, speed: 46, aggro: 240, atkEvery: 2.6, range: 176, def: 0,
      atkAnim: 0.7, hitAt: 0.36, respawn: 150, ranged: true, missile: 'fireball', heals: true },
    /** pustynia. Skorpion: czeka zakopany w piasku (burrow), pod ziemią podchodzi z szybkością burrow.speed i wychodzi, gdy do
     *  bohatera zostanie burrow.out tekseli; na powierzchni zakopuje się znowu, gdy bohater odejdzie dalej niż burrow.lose
     *  (najwcześniej po burrow.stay s). Robal: ledwo pełza, pluje jadem na 10 kafli (venomSpit) */
    scorpion: { name: 'Giant Scorpion', level: 30, hp: 500, dmg: 100, exp: 900, speed: 62, aggro: 224, atkEvery: 1.9, range: 46, def: 25,
      atkAnim: 0.66, hitAt: 0.27, respawn: 120, poison: true, burrow: { speed: 88, out: 52, lose: 130, stay: 4 } },
    worm: { name: 'Giant Sandworm', level: 30, size: 'heavy', hp: 2000, dmg: 160, exp: 3000, speed: 9, aggro: 352, atkEvery: 3.6, range: 320, def: 20,
      atkAnim: 1, hitAt: 0.52, respawn: 240, poison: true, ranged: true, missile: 'venom' },
    /** rekin (src/logic/sharks.ts): w wodzie nie da się z nim walczyć – tylko z lądu (łuk, czary); ugryzienie co atkEvery s */
    shark: { name: 'Shark', level: 10, hp: 300, dmg: 50, exp: 300, speed: 46, aggro: 0, atkEvery: 5, range: 0, def: 10, respawn: 180 },
    /** statek piracki i jego kapitan (src/logic/pirates.ts): jeden wokół Stilden; pirat rzuca klątwą z pokładu na 6 kratek */
    pirate: { name: 'Undead Pirate', level: 20, size: 'heavy', hp: 350, dmg: 150, exp: 600, speed: 34, aggro: 448, atkEvery: 6, range: 192, def: 10,
      atkAnim: 0.7, hitAt: 0.3, respawn: 180, ranged: true, missile: 'orb' },
    pirate_ship: { name: 'Pirate Ship', level: 20, size: 'heavy', hp: 500, dmg: 0, exp: 400, speed: 42, aggro: 0, atkEvery: 1, range: 0, def: 30, respawn: 180 },
  },
  /** statek piracki: odstęp od brzegów i wysepek (4 kratki), pół długości i pół szerokości kadłuba, końce pokładu od środka (teksele),
   *  zauważenie bohatera, na jaką odległość podpływa, najbliżej bohatera przy pojawieniu się, skręt (rad/s), prędkość kuli, złoto za zatopienie */
  pirates: { shore: 128, half: 130, beam: 24, deck: [-61, 77] as [number, number], aggro: 448, keep: 150, far: 700, turn: 0.55, orbSpeed: 160, gold: 300 },
  /** rekiny: ile na całym morzu; po ilu sekundach pływania wpław podpływa jeden (losowo od–do), jak szybko; dalszy niż far
   *  wypływa z głębiny w odległości from; zasięg ugryzienia i promień krążenia (teksele) */
  sharks: { count: 6, wait: [10, 25], chase: 150, far: 420, from: 340, biteRange: 46, circle: 34 },
  /** bandyta-łucznik: staje w zasięgu range i strzela (strzała wylatuje po hitAt s, leci arrowSpeed tekseli/s) */
  banditArcher: { name: 'Bandit Archer', range: 190, atkEvery: 2.2, atkAnim: 0.86, hitAt: 0.58, ranged: true },
  banditArrowSpeed: 320,
  /** pociski goblinów (teksele/s); kula ognia szamana podpala bohatera: burnDps obrażeń na sekundę przez burnTime s */
  boltSpeed: 400,
  shamanFire: { speed: 230, burnDps: 10, burnTime: 2 },
  /** jad robala: leci fly sekund w miejsce, w którym stał bohater; rani, gdy bohater jest wtedy najwyżej radius tekseli od niego */
  venomSpit: { fly: 2, radius: 30 },
  /** szaman co every s leczy najciężej rannego goblina w promieniu radius o pct jego maksymalnego zdrowia (nie siebie) */
  shamanHeal: { every: 3, pct: 0.5, radius: 224 },
  /** rzadki łup z wampira (szansa stała, bez premii ze Szczęścia) */
  vampireLoot: { super_potion: 0.005 },
  /** łup ze skorpiona: fiolka jadu (zlecenie Bogumiła) */
  scorpionLoot: { scorpion_venom: 0.05 },
  /** łup z motyla (szansa stała, bez złota, mikstur i przedmiotów) */
  butterflyLoot: { flying_powder: 0.5 },
  /** wypity kufel ale: premie do atrybutów i odjęte punkty procentowe uniku na czas (s) */
  ale: { time: 60, attrs: { vit: 10, dex: -10 }, dodge: -20 },
  /** skrzynie w podziemiach (raz na postać): złoto za poziom głębokości, mikstury = potions + poziom, szansa na przedmiot tieru 3 */
  dungeonChest: { gold: 300, potions: 1, tier3: [0.25, 0.5, 0.75] },
  /** Super Potion: część maksymalnego zdrowia i many */
  superPotion: 0.2,
  /** łup z bandyty: szansa na każdy materiał osobno (Szczęście zwiększa jak przy przedmiotach) */
  banditLoot: { rope: 0.3, canvas: 0.3, tar: 0.25, iron_bar: 0.25, wicker: 0.25, oil: 0.2 },
  /** odporność potworów na rodzaj obrażeń (0.3 = −30%): szkielet – strzały i broń obuchowa (maczuga) */
  mobResist: { skeleton: { arrow: 0.3, blunt: 0.3 }, golem: { fire: 0.5, arrow: 0.5 },
    pirate: { water: 0.4, fire: -1 }, pirate_ship: { water: 0.4, fire: -1 } } as Partial<Record<string, Partial<Record<'slash' | 'blunt' | 'arrow' | 'magic' | 'fire' | 'earth' | 'water' | 'dark', number>>>>,
  mobsPerCell: 20,
  /** pustynia: ile potworów w komórce (3 z 4 to skorpiony; obozy osobno) */
  desertPerCell: 14,
  /** o ile mniej potworów danego rodzaju niż wynika z losowania (0.3 = 30% mniej) */
  mobThin: { wolf: 0.3, scorpion: 0.3, worm: 0.3 } as Record<string, number>,
  respawn: 30,
  /** potwór nie atakuje gracza, gdy różnica wysokości terenu jest większa (mur ma 120) */
  mobMaxHeightDiff: 30,
  /** po tylu sekundach pościgu za nieosiągalnym graczem potwór wraca */
  mobGiveUp: 3,

  /** potwór przestaje gonić, gdy bohater ucieknie na tyle tekseli (15 kafli) – wraca do domu */
  mobLeash: 480,

  /** walka gracza: odstęp czarów / umiejętności (s) */
  playerAttackEvery: 1.0,
  /** szybkość ataku łukiem i bronią ręczną (Zwinność): przy 10 punktach 1 atak na 3 s, przy 99 – 3 ataki na sekundę */
  attackSpeed: { base: 3, atAgi: 10, perAgi: (3 - 1 / 3) / 89, min: 1 / 3 },
  /** szansa trafienia ciosem i strzałą (bohatera i potworów) w % z różnicy „Zręczność atakującego − Zwinność celu”: punkty
   *  [różnica, szansa], między nimi po prostej. Przy Zwinności 99: Zręczność 40 → 15%, 70 → 60%, 99 → 90%. Czary nie chybiają */
  hitCurve: [[-70, 5], [-59, 15], [-29, 60], [0, 90], [16, 98]] as [number, number][],
  /** wspólny świat (src/logic/online.ts): takty i pozy na sekundę; zasięg widzenia graczy i zapas przy znikaniu (teksele);
   *  maxSpeed – najszybszy dozwolony ruch (teksele/s, z zapasem na skok i szarżę), lag – ile sekund zaległego ruchu przyjąć naraz;
   *  passage – tolerancja miejsca przy portalach, fog – pas mgły na końcu morza; fixEvery – najczęstsze cofanie postaci (s) */
  online: { tick: 10, sight: 1100, sightKeep: 150, maxSpeed: 215, lag: 3, passage: 170, fog: 260, fixEvery: 1, maxPlayers: 60,
    chat: { max: 120, burst: 4, every: 2 },
    /** potwory na serwerze: liczone, gdy gracz jest bliżej niż active; najwięcej obrażeń naraz = base + perLevel × poziom,
     *  a na sekundę rate × tyle (poziom i broń na słowo gracza do kroku 3); reach – najdalszy cel (teksele) */
    mobs: { active: 1300, hit: { base: 500, perLevel: 60, rate: 6 }, reach: 900, /** najdłuższe efekty (s) i odrzut (teksele) */ fx: { stun: 8, root: 20, frozen: 12, curse: 60, darkWeak: 60, knock: 260, pull: 420 } },
    /** pomoc innym (Leczenie, Błogosławieństwo): zasięg i najkrótszy odstęp (s) */
    aid: { range: 420, every: 0.8 } },
  /** strażnicy miasta: promień od posterunku, prędkość, obrażenia, odstęp ciosów (s) */
  guards: { range: 230, speed: 70, hit: 80, every: 0.8 },
  /** mieszkańcy walczący z potworami, które weszły za mury (src/logic/towndefence.ts), wg rodzaju postaci */
  townDefence: {
    guard: { notice: 700, reach: 700, dmg: 140, every: 1.6, speed: 0, shot: 'spear' },          // Walle z muru
    woodcutter: { notice: 480, reach: 40, dmg: 160, every: 1.1, speed: 80 },                    // Gorm, topór
    smith: { notice: 420, reach: 34, dmg: 130, every: 1.0, speed: 60 },                         // Golin, młot
    elder: { notice: 420, reach: 260, dmg: 170, every: 1.8, speed: 50, shot: 'bolt' },          // Mitrandus
    woman: { notice: 380, reach: 240, dmg: 110, every: 1.5, speed: 50, shot: 'spark' },         // Liwia
    vendor: { notice: 260, reach: 200, dmg: 25, every: 1.0, speed: 40, shot: 'apple' },         // Amara
  },
  /** party: najwięcej osób, zasięg podziału (teksele), największa różnica poziomów przy równym podziale expa, ważność zaproszenia (s);
   *  punkty wsparcia: za wyleczone zdrowie, część obrażeń osoby pod Błogosławieństwem, część zdrowia potwora za sekundę osłabienia,
   *  najwięcej punktów wsparcia za jednego potwora (część jego zdrowia) */
  party: { max: 5, range: 1100, levelGap: 15, invite: 60, heal: 1, buff: 0.2, weaken: 0.01, supportMax: 0.5 },
  /** rzucanie czarów: każde pełne 10 Zręczności ponad 10 skraca czas o 0,5 s (do min. 25% czasu) */
  castDex: { fromDex: 10, perTen: 0.5, minPart: 0.25 },
  meleeRange: 34,
  /** zasięg broni wręcz w kaflach (1 kafel = 32 teksele): krótki miecz 1, długi miecz 2, topór 1, długi topór 2, włócznia 3; pięści i maczuga 1 */
  reach: { fists: 1, shortsword: 1, longsword: 2, axe: 1, longaxe: 2, spear: 3, mace: 1 },
  /** cios wręcz trafia do 3 potworów przy bohaterze; obrażenia dzielone losowo (razem 100%) */
  cleaveTargets: 3,
  /** odnowienie skoku (s) */
  jumpCooldown: 5,
  /** skok po terenie (px; taras ma 24): najwyżej tyle w górę; zejście bez skoku z tylu; upadek z więcej niż safe zabiera
   *  perTerrace zdrowia maksymalnego za każdy kolejny taras */
  terrain: { jumpUp: 24, stepDown: 24, stepUp: 24, climb: { time: 0.28, speed: 0.55 }, fall: { safe: 48, perTerrace: 0.1 } },
  bowRange: 180,
  /** łuk i kusza z muru Stilden: zasięg × tyle */
  wallBowRange: 1.2,
  /** zasięg laski czarodzieja (teksele), +1 kafel za 10 Energii ponad 25 */
  staffRange: 208,                 // 160 × 1,3 – zasięg czarów o 30% większy
  /** Odpychająca strzała: 4 kafle, +1 kafel za każde pełne 10 Zręczności ponad 40 */
  knockback: { tiles: 4, fromDex: 40, perDex: 10 },
  /** pocisk magii: mana, odstęp 1,5 s przy 15 Zręczności, −0,025 s za punkt (min. 0,75 s) */
  magicBolt: { mana: 5, every: 1.5, atDex: 15, perDex: 0.025, min: 0.75 },
  stunTime: 3,
  /** uzdrowiciel: Leczenie (HP = base × (1 + 2% za każdy punkt Inteligencji ponad 20); nieumarli – tyle samo obrażeń), Błogosławieństwo siły (+10% Siły) */
  heal: { base: 30, perInt: 0.02, fromInt: 20, mana: 15, cooldown: 3, levelMul: 14 },
  bless: { pct: 0.1, time: 60, mana: 20, cooldown: 60 },
  /** Trzęsienie ziemi czarodzieja: 0,5 s rzucania, 3 kafle wokół, powala małe potwory na 2 s, 10 obrażeń od ziemi każdemu */
  quake: { mana: 40, castTime: 0.5, radius: 96, stun: 2, dmg: 10, cooldown: 10 },
  /** Firebolt czarodzieja: rzucanie 4 s (−0,5 s za 10 Zręczności ponad 10, min. castMin), obrażenia Inteligencja × intMul + 50% od ognia,
   *  podpalenie burnTime s po Inteligencja × burnInt na sekundę */
  firebolt: { range: 8, rangeStepInt: 15, rangeFromInt: 25, castTime: 4, castMin: 1, intMul: 1.5, fireBonus: 0.5, burnTime: 3, burnInt: 1 / 3, mana: 35, cooldown: 5 },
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
  /** tupnięcie półolbrzyma (zamiast przewrotu): zamach, promień, odrzut o 1 kafel (teksele) */
  stomp: { windup: 0.22, time: 0.5, radius: 96, push: 32, cooldown: 8 },
  charge: { windup: 0.2, dist: 128, speed: 300, stun: 2, cooldown: 10, hitDist: 20 },
  /** Rotatoro minotaura: obrót z toporem – mult obrażeń wszystkim potworom w promieniu radius tekseli (2 kafle) */
  rotatoro: { mana: 50, cooldown: 10, radius: 64, mult: 1.5 },
  /** umiejętności z arkusza „Rasy, klasy, umiejętności” (mana, odnowienie, rzucanie w s; promienie i odległości w tekselach).
   *  Nazwy, opisy i miejsce w drzewku: src/data/skills.ts; każda ranga ponad pierwszą dodaje `rank` */
  skills: {
    power: { mana: 10, cooldown: 5, mult: 2, rank: 0.1 },
    knockdown: { mana: 15, cooldown: 10, stun: 3, rank: 0.5 },
    parry: { rank: 3 },
    /** Wirujący atak (nie minotaur): trzy obroty jak Rotatoro */
    whirl: { mana: 50, cooldown: 10, radius: 64, mult: 1.5, rank: 0.1 },
    /** Rzut łańcuchem: przyciąganie pull s, potem cios rękojeścią i ogłuszenie stun s; zasięg range tekseli */
    chain: { mana: 30, cooldown: 5, dmg: 30, pull: 1, stun: 2, range: 224, rank: 0.1 },
    /** Piękna seria: mana na start i na minutę; cięcie co every części odstępu zwykłych ataków (min. minEvery s) */
    flurry: { mana: 10, manaPerMin: 200, cooldown: 1, every: 0.5, minEvery: 0.3, rank: 0.1 },
    double: { mana: 10, cooldown: 5, rank: 0.1 },
    push: { mana: 30, cooldown: 5, rank: 1 },
    /** Deszcz strzał: pole 3 × 3 kafle (half – połowa boku), strzały spadają po fall s */
    shower: { mana: 45, cooldown: 3, atDex: 10, perDex: 0.025, min: 0.5, half: 48, mult: 1.2, fall: 0.7, arrows: 5, rank: 0.1 },
    /** Paraliżująca strzała: kula leci speed razy wolniej od strzały; potwór stoi root s, ale nadal bije w swoim zasięgu */
    paralyse: { mana: 40, cooldown: 10, atDex: 30, perDex: 0.025, min: 0.5, root: 10, speed: 0.5, rank: 1 },
    pierce: { mana: 15, cooldown: 1, mult: 1, rank: 0.1 },
    camouflage: { mana: 10, manaPerSec: 5, cooldown: 3, rank: 0.5 },
    firebolt: { rank: 0.1 }, quake: { rank: 5 }, shield: { mana: 20, cooldown: 30, rank: 0.05 },
    /** Ściana ognia: 1 × 3 kafle na time s (+timePerInt za Inteligencję ponad fromInt, najwyżej maxTime); od pass odporności da się przejść */
    firewall: { mana: 60, cooldown: 4, cast: 2, atDex: 40, perDex: 0.025, range: 256, intMul: 0.25, time: 6, timePerInt: 0.025, fromInt: 40, maxTime: 10, push: 32, pass: 0.6, every: 0.8, rank: 0.1 },
    waterwalk: { mana: 15, manaPerMin: 100, cooldown: 3, rank: 0.1 },
    /** Lodowa strzała: zamrożenie freeze s; przy odporności na wodę 50% – 2 s (freezePerResist s za 100% odporności) */
    icearrow: { mana: 40, cooldown: 1, cast: 5, intMul: 0.5, freeze: 10, freezePerResist: 16, rank: 0.1 },
    /** Meteor: pełne obrażenia w promieniu hit, odłamki (shard części obrażeń) w promieniu radius */
    meteor: { mana: 120, cooldown: 3, cast: 12, castMin: 3, dexPct: 0.04, range: 320, mult: 5, intMul: 0.25, hit: 40, radius: 160, shard: 0.3, stun: 2, rank: 0.1 },
    heal: { rank: 0.1 }, bless: { rank: 0.02 },
    /** Ostrze cieni: mult obrażeń + strBonus za każde pełne 5 Siły; przez weakTime s odporność celu na mrok −weak */
    shadowblade: { mana: 30, cooldown: 10, mult: 1.5, strBonus: 10, strStep: 5, weak: 0.3, weakTime: 3, rank: 0.1 },
    darkshield: { mana: 40, cooldown: 90, cast: 5, time: 30, chance: 0.2, heal: 0.25, rank: 0.03 },
    curse: { mana: 100, cooldown: 10, cast: 1, range: 224, cut: 0.2, time: 10, rank: 1 },
    // ---- nowe czary czarodzieja (arkusz „Umiejętności”, grudzień 2026) i Headshot łowcy
    /** Spowolnienie: ruch, ataki i uniki celu wolniejsze o cut przez time s (+rank s za rangę); na randze 5 – obszar 4 × 4 kafle */
    slow: { mana: 40, cooldown: 3, range: 288, cut: 0.5, time: 5, rank: 1, areaRank: 5, area: 64, areaTime: 9 },
    /** Łańcuch piorunów: pierwszy cel mult × broń + intMul × Inteligencja, kolejne (najbliżej bohatera) × fall */
    chainlight: { mana: 80, cooldown: 10, cast: 2, atDex: 40, perDex: 0.025, min: 0.5, range: 288, mult: 2.5, intMul: 0.5, fall: [1, 0.8, 0.6, 0.4, 0.2], hop: 0.12, rank: 0.1 },
    /** Icenova: lodowy krąg do radius tekseli, mult × broń + Inteligencja / 3, zamrożenie freeze s */
    icenova: { mana: 75, cooldown: 1, radius: 160, grow: 0.5, mult: 3, intMul: 1 / 3, freeze: 2, rank: 0.1 },
    /** Ognista kula: toczy się dist tekseli pasem 2 kafli (half od środka), mult × broń + Inteligencja / 2, podpala */
    fireball: { mana: 40, cooldown: 1, cast: 2, atDex: 40, perDex: 0.025, min: 0.5, dist: 160, half: 32, speed: 200, mult: 1.5, intMul: 0.5, trail: 1, rank: 0.1 },
    /** Potężny wicher: odpycha o push tekseli (+rank za rangę) potwory w pasie len × 2·half w stronę kursora */
    gale: { mana: 90, cooldown: 1, cast: 1, len: 224, half: 48, push: 192, rank: 16 },
    /** Implozja: mult × broń + intMul × Inteligencja (ziemia); energia zbiera się gather s, wybuch burst s */
    implosion: { mana: 500, cooldown: 10, cast: 5, range: 288, mult: 15, intMul: 5, gather: 1.5, burst: 0.5, rank: 0.1 },
    /** Portal do najbliższego miasta: stoi time s obok bohatera, wejście – przeniesienie */
    portal: { mana: 100, cooldown: 1, cast: 2, atDex: 40, perDex: 0.025, min: 0.5, time: 60, gap: 44, radius: 14 },
    /** Headshot: celowanie cast s; szansa chance + perTen za każde 10 Zręczności ponad fromDex (+rank za rangę); trafienie mult × obrażenia */
    headshot: { mana: 100, cooldown: 15, cast: 5, chance: 0.2, perTen: 0.05, fromDex: 50, mult: 10, rank: 0.02, max: 0.95 },
  },
  /** Przywołanie żywiołaka (czarodziej): rzucanie cast s, każda ranga ponad pierwszą +perRank do wszystkich statystyk i czasu życia.
   *  hp, def (pancerz), dmg, every – odstęp ataków (s; aspd 0,5/s → 2 s), life (s), range – zasięg ataku, speed – teksele/s.
   *  Woda leczy bohatera co healEvery s o heal zdrowia i mana many; ogień bije do targets potworów w promieniu splash;
   *  powietrze daje bohaterowi +buff szybkości i uniku. Grafiki: assets/art/elementals (paczka glastemia_zywiolaki_v1) */
  elementals: {
    mana: 400, cooldown: 240, cast: 10, perRank: 0.1, follow: 56, guard: 256, catchUp: 640,
    earth: { hp: 4000, def: 150, dmg: 200, every: 2, life: 120, range: 44, speed: 62 },
    water: { hp: 2400, def: 70, dmg: 100, every: 1.25, life: 120, range: 44, speed: 72, heal: 500, mana: 300, healEvery: 30 },
    fire: { hp: 1000, def: 100, dmg: 350, every: 1, life: 120, range: 128, speed: 80, targets: 3, splash: 72 },
    air: { hp: 2500, def: 50, dmg: 50, every: 0.5, life: 180, range: 192, speed: 92, buff: 0.15 },
  },
  /** cechy ras: szał orka (poniżej rage.hp zdrowia), niziołka potwory zauważają dopiero z aggro tekseli, odporności */
  races: {
    orcRage: { hp: 0.3, dmg: 0.3, speed: 0.2 },
    halflingAggro: 160,
    resist: { undead: { dark: 0.1 }, halfgiant: { fire: 0.03, air: 0.03, earth: 0.03, water: 0.03, poison: 0.03, dark: 0.03 } },
  },
  /** punkty umiejętności: za poziom, najwyższa ranga */
  skillPointsPerLevel: 1, maxRank: 5,
  /** regeneracja w siadzie: zdrowie i mana +20% maksimum na minutę (ponad zwykłą regenerację) */
  sitRegenPerMin: 0.2,
  vitRegenPerMin: 30,
  startArrows: 200,

  /** postać */
  startPoints: 10,
  /** punkty atrybutów na najwyższym poziomie starczają na dwa atrybuty po 99 i trzeci do 60 (attrBudget w logic/character.ts) */
  attrGoal: [99, 99, 60],
  /** reset atrybutów i umiejętności u Dagastusa (złoto) */
  /** stylistka Clara: nowa fryzura i kolor włosów (złoto) */
  stylist: { price: 300 },
  respec: { price: 3000 },
  /** dodatkowa mana Czarodzieja za punkt Inteligencji na każdy poziom powyżej 1. (99 poziom i 99 INT = 3000 many) */
  wizardMana: 0.2561,
  /** obrażenia gracza = broń + atrybut × mnożnik: wręcz (i pięści) Siła, na odległość (łuk) Zręczność, magia Energia */
  attrDamage: { melee: 1, ranged: 1, magic: 0.5 },
  maxLevel: 100,
  /** najwyższa wartość atrybutu z punktów (klasa + rasa + rozdzielone); przedmioty i posiłki dodają ponad to */
  attrMax: 99,
  /** zdrowie: 100 + 10 za punkt Witalności, a z poziomem dochodzi część klasowa. Tabela: zdrowie na poziomie 99
   *  [z samą Witalnością klasy, z Witalnością 99]; kształt krzywej ((poziom − 1) / 98)^pow – pierwsze poziomy prawie bez zmian */
  hp: { base: 100, perVit: 10, pow: 1.3, at99: {
    warrior: [11500, 17000], hunter: [6500, 9500], wizard: [5000, 8000], healer: [7500, 11500], darkknight: [9500, 14500],
    paladin: [13500, 20000], champion: [9500, 14500], halfgiant: [14000, 19000], druid: [7500, 11500], shaman: [6500, 10000],
    bard: [6500, 9500], assassin: [6000, 9000], necromancer: [5500, 8500],
  } as Record<string, [number, number]> },
  /** poziomy potworów. Statystyki w `mobs` są na poziomie `level` potwora; na innym poziomie mnożone przez 1 + mul·((L − 1)/98)^pow.
   *  Zręczność i Zwinność: base + per × poziom (+ poprawka rodzaju). zones – zakresy poziomów krain (biom), cells – wyjątki */
  mobLevels: {
    hp: { mul: 45, pow: 1.3 }, dmg: { mul: 30, pow: 1.3 }, exp: { mul: 16, pow: 1.1 },
    dex: { base: 10, per: 0.8, kind: { bat: 8, golem: -12, zombie: -6, goblin_sniper: 8, worm: 6 } as Record<string, number> },
    agi: { base: 5, per: 0.55, kind: { bat: 20, vampire: 12, wraith: 8, wolf: 2, zombie: -6, golem: -16, worm: -18 } as Record<string, number> },
    zones: { meadow: [1, 3], forest: [2, 6], river: [4, 8], hills: [6, 10], greenhills: [7, 10], ruins: [8, 12], cemetery: [12, 16], darkforest: [14, 20],
      crags: [18, 26], hollows: [24, 30], pass: [32, 38], camp: [10, 14], sea: [10, 14], desert: [30, 30], desertcamp: [28, 32],
      crypt1: [10, 14], crypt2: [15, 20], cave1: [44, 50], cave2: [56, 64], cave3: [68, 76], ship1: [15, 20] } as Record<string, [number, number]>,
    cells: {} as Record<string, [number, number]>,
  },
  /** exp potrzebny na poziomie L, żeby awansować (indeks = poziom; po awansie licznik od zera).
   *  Poziomy 1–4 liczone w wilkach z łąki (najsłabszy, poziom 1: 45 exp): 2 wilki na 2. poziom, 6 na 3., 20 na 4., 50 na 5.;
   *  poziom 5 ustalony ręcznie, dalej ≈ 3500·(L/5)^1,6·1,01^(L−5), zaokrąglone, przyrosty niemalejące. */
  expToNext: [
    0,
    90, 270, 900, 2250, 3500, 4700, 6100, 7600, 9300, 11000,  // 1–10
    13000, 15000, 17500, 20000, 22500, 25000, 28000, 31000, 34000, 37500,  // 11–20
    41000, 44500, 48000, 52000, 56000, 60500, 65000, 69500, 74000, 79000,  // 21–30
    84000, 89500, 95000, 101000, 107000, 113000, 119000, 125000, 131000, 138000,  // 31–40
    145000, 152000, 160000, 168000, 176000, 184000, 192000, 200000, 209000, 218000,  // 41–50
    227000, 237000, 247000, 257000, 267000, 277000, 288000, 299000, 311000, 323000,  // 51–60
    335000, 347000, 359000, 372000, 385000, 399000, 413000, 427000, 441000, 456000,  // 61–70
    471000, 486000, 502000, 518000, 535000, 552000, 569000, 587000, 605000, 623000,  // 71–80
    642000, 662000, 682000, 702000, 722000, 743000, 764000, 786000, 809000, 832000,  // 81–90
    855000, 878000, 903000, 928000, 953000, 979000, 1005000, 1032000, 1060000,  // 91–99
  ],

  /** łup */
  goldMax: 20,
  potionPct: 0.15,
  hpPotChance: 0.2,
  mpPotChance: 0.15,
  itemChance: { wolf: 0.02, skeleton: 0.04, zombie: 0.06, spider: 0.06, golem: 0.25, bandit: 0.06,
    vampire: 0.3, wraith: 0.1, bat: 0.02, butterfly: 0, goblin: 0.06, goblin_sniper: 0.06, goblin_shaman: 0.08, shark: 0, pirate: 0, pirate_ship: 0, scorpion: 0.1, worm: 0.3 },
  /** dusze potworów (src/data/souls.ts): szansa z potwora (stała, bez Szczęścia), sloty wg poziomu przedmiotu, dwuręczna broń +twoHanded
   *  (nie ma przy niej tarczy), najwyżej max; opłata za wyjęcie jednej duszy (Loftus) */
  souls: { chance: 0.0005, slots: [1, 2, 3], twoHanded: 1, max: 4, extract: 10_000 },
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
  /** zwój powrotu do miasta: cena, czas otwierania (s) */
  townScroll: { price: 50, time: 5 },
  /** Tornemia: cena zwoju, mnożnik wartości wyposażenia w sklepach wg poziomu 1–3, cena mikstury */
  /** zadanie Odrica: exp za rozmowę z przywódcą, nagroda za rozdział I */
  alliance: { talkExp: 400, exp: 3000, gold: 500 },
  tornemia: { scroll: 500, markup: [1, 2, 4], potion: 25 },
  /** Flying Powder: cena, przerwa między użyciami (s), najmniejsza odległość skoku (teksele) */
  flyingPowder: { price: 30, cooldown: 3, minDist: 320 },
  port: { tar: 15, rope: 8 },
  /** rzemiosło (łowienie, ścinanie): PD do nauki poziomów 2–10 (indeks = poziom − 1), opłata u trenera = poziom × feePerLevel,
   *  PD za czynność; minigierka: zielone pole od arcMin° (poziom 1) do arcMax° (poziom 10), obrót znacznika (s), maks. obrotów */
  crafting: { exp: [0, 300, 800, 1800, 3300, 5000, 7500, 10000, 15000, 30000], feePerLevel: 1000, expPerAction: 10, greenExpMul: 3, arcMin: 24, arcMax: 100, spin: 1.1, spins: 3,
    /** ścinanie i górnictwo: o tyle szybciej za każdy poziom umiejętności powyżej poziomu drzewa / złoża (0.15 = +15%) */
    speedPerLevel: 0.15 },
  /** straganiarka na targu: ceny jedzenia i kwiatów */
  market: { apple: 3, potato: 2, fish: 10, bread: 4, flowers: 6, bottle: 5, flying_powder: 30 },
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
  /** warsztat oblężniczy: koszt katapulty; etapy: tolerancja odłożenia belki (px), napięcie na szarpnięcie korbą, opadanie
   *  napięcia na s, żółte i zielone pole (powyżej – lina pęka), najdalszy strzał próbny (px) */
  siegeworks: { catapult: { gold: 400, mats: { wood: 40, rope: 12, iron_bar: 8, nails: 40 }, exp: 1000 },
    balloon: { gold: 900, mats: { canvas: 10, wicker: 8, rope: 20, oil: 4, wood: 20 }, exp: 1600 },
    snap: 14, tap: 0.12, decay: 0.2, yellow: 0.45, green: [0.62, 0.86], maxRange: 330 },
  /** wierzchowce (src/logic/mount.ts): od poziomu, premia do prędkości; kłus zamiast uniku i skoku: × prędkość jazdy, czas i przerwa (s);
   *  obrażenia z siodła wg rangi umiejętności „Mounted Combat” (wojownik, paladyn, mroczny rycerz) */
  mount: { level: 25, speed: 0.15, canter: { speed: 1.5, time: 2, cooldown: 10 }, dmg: [0.75, 0.8, 0.85, 0.9, 1] },
  /** ile kłód (od, do – losowo) wypada ze ściętego albo wyrwanego drzewa */
  logs: [1, 3],
  /** półolbrzym wyrywa drzewa (src/logic/uproot.ts): czas (s) przy drzewie 1 poziomu, +10% czasu i obrażeń za każdy wyższy poziom,
   *  wymagana Siła (30, +7 za poziom), zasięg rzutu w kaflach (+1 za każde 15 Siły ponad 60), obrażenia dmg + Siła, bok kwadratu
   *  rażenia (kafle), ogłuszenie (s), szansa na drewno, prędkość lotu (teksele/s), przerwa między wyrwaniami (s) */
  uproot: { time: 3, perLevel: 0.1, str: 30, strPerLevel: 7, range: 6, rangeFrom: 60, rangePer: 15, dmg: 200, area: 4, stun: 3, wood: 0.1, speed: 330, cooldown: 30 },
  /** balon bojowy (src/logic/balloon.ts): pompowanie (s), prędkość (× chód) wg klasy jakości, wysokość lotu (px), wznoszenie (s),
   *  wytrzymałość powłoki wg klasy (strzały wrogów), po zestrzeleniu: część maks. zdrowia bohatera i czas łatania (s);
   *  bomby: przerwa (s), promień (teksele), obrażenia z poziomem, czas spadania (s) */
  balloon: { setup: 5, speed: [1.35, 1.45, 1.55, 1.7], alt: 200, rise: 2.2, hp: [600, 900, 1300, 1800], crash: 0.25, patch: 60, reach: 100, base: 40, slope: 14,
    bomb: { every: 30, radius: 64, dmg: 70, dmgPerLevel: 11, fall: 0.8 } },
  /** pas przy krawędzi komórki miasta, który leży już za murem (teksele) */
  townMargin: 56,
  /** katapulta w polu (src/logic/catapult.ts): rozstawianie (s), wytrzymałość × klasa, zużycie na strzał; ładowanie (s), prędkość pchania
   *  (× chód), obrót (rad/s); z pomocnikiem ładowanie ×helpLoad, pchanie ×helpPush szybciej; zasięg, promień i prędkość kamienia
   *  (teksele), drzewa w promieniu treeRadius od uderzenia padają, chwila wyrzutu (s), rozrzut wg klasy jakości na pełnym zasięgu, kąt strzału od dziobu (rad); obrażenia z poziomem */
  catapult: { setup: 4, hp: 400, shotWear: 4, load: 6, helpLoad: 1.8, push: 0.225, helpPush: 1.6, turn: 0.9, treeRadius: 56, rear: 79, rears: [79, 66, 54, 42, 30], side: 16, slope: 14, crewSlope: 26,
    range: { min: 130, max: 620 }, radius: 72, stoneSpeed: 420, delay: 0.1, spread: [64, 48, 34, 18], arc: 0.25, dmg: 90, dmgPerLevel: 14, reach: 110 },
  /** Tavern Knives: piwo przed rundą (mnożnik punktów, kołysanie celownika px), Zręczność zwęża kołysanie (na punkt ponad 5,
   *  najwyżej dexMax), pełny cykl znacznika siły (s, tam i z powrotem), czas na rzut gracza (s, potem nóż leci sam), zielone pole siły, o ile px niżej za słaby rzut (× brakująca siła), premie, rozrzut rywala (px) */
  knives: { ale: [{ mul: 1, sway: 16 }, { mul: 1.5, sway: 25 }, { mul: 2, sway: 35 }, { mul: 3, sway: 50 }], dexPer: 0.005, dexMax: 0.15,
    cycle: 0.9, throwTime: 6, green: [0.62, 0.8], drop: 60, apple: 75, split: 25, splitR: 5, rivalSigma: 30, rivalPerLevel: 1.6 },
  /** kwiaty w donicach odrastają po tylu sekundach */
  flowerRegrow: 20,
  /** quest „The Stone Face” (src/logic/stoneface.ts): handel u Ellie (tytoń fajkowy, lutnia), nagrody (paczka tytoniu dla Amary,
   *  uleczenie woźnicy), zbieractwo: muchomorów naraz na cmentarzysku i co ile s nowy, odrost jagód na krzaku (s) */
// zlecenia Walle'a i Gorma (src/logic/jobs.ts)
  jobs: {
    beasts: { wolves: 20, skeletons: 20, exp: 2000, gold: 500 },
    /** bandits – ilu trzeba zabić w obozie, radius – jak daleko od ogniska zabity bandyta liczy się do obozu */
    camps: { camps: 3, bandits: 3, radius: 700, exp: 3000, gold: 1000 },
    ales: { price: 20, exp: 500, gold: 500, scrolls: 10 },
    logs: { logs: 15, axe: 'axe2', exp: 300 },
    /** Bogumił: fiolka jadu skorpiona na rodzinną nalewkę */
    venom: { exp: 2000, gold: 2500, ale: 10 },
  },
  /** odkrywanie mapy świata: promień odsłonięcia pieszo i z balonu (teksele) */
  explore: { radius: 420, air: 760 },
  /** oaza na pustyni (środek jak OASIS w tools/desert.py): regeneracja na minutę i premia do Zwinności na czas (s) */
  oasis: { g: [2080, 11740], radius: 135, perMin: 300, agi: 10, time: 30 },
  /** gry karczemne: najwyższa stawka przeciw Striderowi i między graczami */
  stakes: { npc: 25, players: 1000 },
  /** zadanie Mitrandusa (zwój Meremora, katakumby): doświadczenie, złoto, zwoje powrotu */
  meremor: { exp: 3000, gold: 1000, scrolls: 10 },
  /** Dagastus w katedrze: zasięg rozmowy (teksele), czas na odpowiedź (s), pytania do modelu na godzinę (postać) i na dobę (cały serwer) –
   *  ponad limit odpowiadają gotowe wskazówki */
  oracle: { range: 170, timeout: 20, perHour: 20, perDay: 300 },
  stoneface: { tobacco: 30, lute: 500, parcelGold: 40, parcelExp: 100, cureGold: 150, cureExp: 300, toadMax: 3, toadRespawn: 60, berryRegrow: 60 },
  /** strażnik postępu na serwerze (src/logic/guard.ts): ile sekund gry kosztuje najwyżej jedna sztuka zbieractwa (z zapasem – szybciej
   *  się nie da), rekin, partia w karczmie i czynność rzemieślnicza; zapas czasu na start i najwięcej na później (s) */
  guard: { fish: 4, wood: 0.85, iron_ore: 1.5, lentil: 2.5, flowers: 0.5, berries: 0.5, toadstool: 0.5, shark: 20, pirate: 180, game: 10, craft: 1.5, start: 60, bank: 1800 },
  /** konta (server/accounts.ts): hasło, sesja (dni), kod zmiany hasła (minuty, próby), nieudane logowania na okno (minuty) z adresu i na login,
   *  nowe konta z jednego adresu na godzinę */
  account: { passMin: 10, passMax: 128, sessionDays: 30, codeMin: 30, codeTries: 5, failMax: 10, failMaxLogin: 60, failMin: 15, registerPerHour: 10 },
} as const;
