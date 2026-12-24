// Glastemia – punkt wejścia: wczytanie danych, świat 3×3 (bieżąca komórka), pętla gry.
import { Application, Graphics, Container, Rectangle, Sprite, Texture, TextureStyle, type TextureSource } from 'pixi.js';
import { assetUrl, loadAssets, loadImage, prefetchCell, type Assets } from './assets';
import { CharSheet, type FrameSource } from './chars/sheet';
import { CLASS_WEAPON, ITEMS, classOk, isFlyingPowder, isTownScroll, sanitizeInventory, type MaterialId } from './logic/items';
import { canRestyle, CLASSES, EXP_TO_NEXT, isPackRace, kitOf, restyle, sameHair, type Look } from './logic/character';
import type { SavedChar } from './logic/save';
import { Account, GameStore } from './net/account';
import { artUrl, loadArtManifest } from './ui/art';
import { dollReady, heroActionsReady, loadDoll, loadHeroActions, playerSheet, prepareLook } from './chars/doll';
import { CLARA_LOOK, GORM_LOOK } from './game/townfolk';
import { loadMinotaur, minoKit, minotaurSheet } from './chars/minotaur';
import { loadPack, packSheet } from './chars/racepack';
import { DAGASTUS_INTRO, DAGASTUS_RESPEC, localHint } from './data/oracle';
import { cathedralOpen, MEREMOR_TITLE, meremorDialog, meremorFromSave, SCROLL_LEVEL, type MeremorState } from './logic/meremor';
import { TavernSiegeWindow } from './ui/tavernsiege';
import type { TavernStats } from './logic/tavernsiege';
import { loadNpcPack, loadWolfPack, npcSheet } from './chars/npcpack';
import { nameLabel } from './ui/worldlabel';
import { FogBank } from './render/fog';
import { Ravens } from './render/ravens';
import { faceOf } from './chars/face';
import { TreeManager } from './game/trees';
import { PlanterManager } from './game/planters';
import { BALANCE } from './data/balance';
import { isMaterial } from './logic/items';
import { FishingManager, type FishSpot } from './game/fishing';
import { CryptBats } from './render/cryptbats';
import { Minigame } from './game/minigame';
import { CraftingWindow } from './ui/crafting';
import { StylistWindow } from './ui/stylist';
import { bobberOffset } from './chars/fishing';
import { fishChance, rollFish } from './logic/fishing';
import { CRAFT_NAMES, CRAFT_TRAINER, FISH, ORES, TREE_LEVEL, WOOD, canTrain, craftActionExp, gatherSpeed, gainCraftExp, sanitizeCrafting, toolReach, train as trainCraft, trainFee, type CraftId } from './logic/crafting';
import { createMenu, legacyLook, lookOf, portraitOf, titleOf, type MenuApi } from './ui/menu';
import { Camera } from './camera';
import { powderSpot } from './logic/powder';
import { nearestWalkable } from './logic/pathfinding';
import { nearestTown, type Town } from './logic/townscroll';
import type { Elem } from './game/arcana';
import { inHull } from './logic/barges';
import { Hero, Npc, HERO_SPEED, BOAT_HULL } from './entities/actors';
import { Controls } from './input';
import { fallDamagePct, planJump } from './logic/jump';
import { WorldGrid } from './world/grid';
import { BIND_KEYS, classActions, jumpDistance, sanitizeBinds, autoBind, validAction, type ActionId, type BindKey, type Binds } from './logic/actions';
import { cellStep, fogCrossing, MAP_VERSION, migratePlace } from './logic/cells';
import { SkillTreeWindow } from './ui/skilltree';
import { WorldMapWindow } from './ui/worldmap';
import { areaOf, mapPlaces, mapRegions } from './data/mapplaces';
import { isBridge } from './logic/decks';
import { tornemiaFolk } from './data/tornemia';
import { loadCityFolk, loadCityLooks } from './chars/cityfolk';
import { Herds } from './game/herd';
import { TornemiaLife } from './game/tornemia';
import { LoftusWindow } from './ui/loftus';
import { QuestLogWindow, QuestTracker } from './ui/questlog';
import { QuestGuide } from './render/guide';
import { exploredFromSave, exploredToSave, reveal } from './logic/explore';
import { gormDialog, innDialog, jobKill, jobMark, jobReady, jobReward, jobsFromSave, JOB_TITLES, logsToGive, rewardText, walleDialog, WALLE_JOBS, type JobId } from './logic/jobs';
import { logFromSave, questEntries, type QuestEntry, type Spot } from './logic/questlog';
import { BERRY_SPOTS, TOAD_SPOTS } from './data/foragespots';
import { Atlas } from './render/atlas';
import { Effects } from './render/effects';
import { loadLevelUp } from './render/levelup';
import { CursorRing } from './ui/cursorring';
import { Portal } from './render/portal';
import { Sky } from './render/sky';
import { Xray } from './render/xray';
import { sidestep, type Passer } from './game/passing';
import { SeaLife } from './render/sealife';
import type { CellPos, DungeonInfo, GameBridge, InteriorInfo } from './types';
import { createHud } from './ui/hud';
import { createMinimap, type MinimapFrame } from './ui/minimap';
import { Floaters } from './ui/floaters';
import { MobManager } from './game/mobs';
import { PlayerCombat } from './game/combat';
import { InventoryController } from './game/inventory';
import { LootManager } from './game/loot';
import { rollChest, rollLoot, type LootRoll } from './logic/items';
import { NetMobs } from './game/netmobs';
import { PartyWindow } from './ui/party';
import { StoneFx } from './game/catapult';
import { ICON_BOOK, ICONS, ICONS2, skillIcon } from './ui/icons';
import { AIMED, nodeInfo, SKILL_DEFS, type NodeId, type SkillId } from './data/skills';
import { startSkills } from './logic/skilltree';
import { QUEST_KILLS, QUEST_REWARD, QUEST_TITLE, QuestUi, questFromSave, questKill } from './game/quest';
import { StoneFaceUi } from './game/stoneface';
import { ForageManager, type ForageRef } from './game/forage';
import { ALLIANCE_TITLE, allianceFromSave, allianceStep, allMet, leaderByName, leaderDialog, odricDialog, LEADERS, ODRIC } from './logic/alliance';
import { SF_TITLE, sfDialog, stoneFaceFromSave, type Effect, type SfWho } from './logic/stoneface';
import { ShopWindow, type ShopRow, type ShopState } from './ui/shop';
import { StashWindow, type StashState } from './ui/stash';
import { RespawnWindow } from './ui/respawn';
import { SpellFx } from './game/spells';
import { INV_MOVE } from './ui/inventory';
import { StashStore, deposit, withdraw } from './logic/stash';
import { GuardManager } from './game/guards';
import { Fountain } from './render/fountain';
import { StoneHead } from './render/stonehead';
import { sfx } from './audio/sfx';
import { music } from './audio/music';
import { Townfolk } from './game/townfolk';
import { LoadingScreen } from './ui/loading';
import { CART_MAX, CART_SLOTS, ELLIE, INN, MARKET, OFFERS, STALLS, STOCK, TRADE_SLOTS, buyCart, canAddToCart, canAddToTrade, cartTotal, groupKeys, stackOffer, potionSellPrice, sellPrice, sellTrade, tradePrice, tradeTotal } from './logic/shop';
import { RARITY_COLOR, describe as describeItem } from './logic/items';
import { itemIcon } from './ui/icons';
import { isSeaMob, skillsOf, damageMob, deathPenalty, dist, seeded, type Mob, type MobEvent, type Vec, mobDef } from './logic/combat';
import { World, type Item, type PlanterRef } from './world/world';
import { depthOf, dirOfOct, unrotVec, worldOct } from './world/view';
import { loadMount } from './game/mount';
import { mountError, mountOf, rideSpeed } from './logic/mount';
import { Online, serverUrl } from './net/online';
import { OtherPlayers } from './game/players';
import type { Pose } from './logic/online';
import { StructureManager } from './game/structures';
import { OreManager, type OreRef } from './game/ores';
import { Boat, isBoatItem } from './game/boat';
import { loadSiege, Siege } from './game/catapult';
import { helps, catapultClass, clampShot, crewSpot, facing, fits, isCatapult, newCatapult, pushSpeed, shoot as shootStone, stoneDamage, turned, wearOf, crewAt, rolls } from './logic/catapult';
import { SmithingWindow } from './ui/smithing';
import { ShipyardWindow } from './ui/shipyard';
import { WorkshopWindow } from './ui/workshop';
import { KnivesWindow } from './ui/knives';
import { SIEGE_CLASSES, siegeExp } from './logic/siegeworks';
import { canUproot, clampThrow, inBlast, throwDamage, throwRange, uprootStr } from './logic/uproot';
import { Uproot } from './game/uproot';
import { altitude, balloonFrame, balloonHp, besideBasket, bombDamage, canLand, flySpeed, hitBalloon, isBalloon, newBalloon, startLanding, stepBalloon, takeOff, type Balloon } from './logic/balloon';
import { BalloonView, basketLift, loadBalloon } from './game/balloon';
import { CAPTAIN_ROUTE, GOLIN_ROUTE, STRUCT_FOLK } from './data/structures';
import { rollOre, smeltable } from './logic/mining';
import { QtyDialog } from './ui/qtydialog';
import { ConfirmDialog } from './ui/confirm';
import { SOUL_BY_ID } from './data/souls';
import { itemAt, socketError } from './logic/souls';
import { soulText } from './logic/items';
import { BOAT_CLASSES, buildExp, payFor } from './logic/shipyard';
import { PORT as PORT_OFFERS } from './logic/shop';
import { loadStripPacks } from './chars/strippack';
import { Night, nightAmount } from './render/night';
import { Mist } from './render/mist';
import './style.css';

declare global {
  interface Window {
    /** gotowość gry i stan do testów w przeglądarce */
    __ready?: boolean;
    __menu?: MenuApi;
    __game?: {
      /** Tavern Siege: otwarcie wyzwania Stridera, stan gry, zagranie karty (i – indeks w ręce, discard – odrzucenie) */
      siege: (cmd?: 'open' | 'state' | 'fast', i?: number, discard?: boolean) => unknown;
      gold: () => number;
      /** wspólny świat: połączenie i widoczni gracze (u, v – globalnie) */
      online(): { connected: boolean; players: { name: string; level: number; u: number; v: number; frame: string; shown: boolean; boat: boolean }[] };
      /** portale przed drzwiami wnętrz (sklep, karczma) */
      door(key: string): { u: number; v: number } | null;
      /** obrót widoku (0–3) i jego zmiana */
      rot(): number; rotate(dir: 1 | -1): Promise<void>;
      /** imię NPC we wnętrzu (kupiec / karczmarz) */
      npcName(): string | null;
      cell(): { cx: number; cy: number; name: string }; hero(): { u: number; v: number; h: number; upper: boolean }; goTo(u: number, v: number): boolean;
      place(u: number, v: number): void; warp(cx: number, cy: number, u: number, v: number): Promise<void>; busy(): boolean;
      outlines(): number; shop(): { u: number; v: number };
      mobs(): { id: number; kind: string; hp: number; exp: number; state: string; u: number; v: number }[]; attack(id: number): void; skill(i: number): void; hurt(n: number): void; peace(on: boolean): void; dashReady(): boolean; dash(): void; casting(): boolean; mobBurn(id: number): number; talkToMerchant(): void; shopOpen(): boolean; tradeAdd(key: string): void; trade(): string[]; openStash(): void; stashOpen(): boolean; moveMob(id: number, u: number, v: number): void; mobState(id: number): string; guards(): { u: number; v: number; target: number | null }[]; folk(): { name: string; u: number; v: number }[]; sitting(): boolean; benches(): { u: number; v: number; axis: string }[]; useBench(i: number): void; seats(): number; knives(cmd: 'open' | 'stake' | 'act' | 'throw' | 'state' | 'advance', a?: number, b?: number | string, c?: number): ReturnType<KnivesWindow['state']>; windows(): { map: boolean; tree: boolean }; music(): { playing: boolean; volume: number; fade: number; gap: number; inTown: boolean; zone: string | null; zones: Record<string, { playing: boolean; fade: number }> }; useSeat(i: number): void; talkTo(name: string): void; trees(): number; planters(): { u: number; v: number; empty: boolean }[]; interactLabel(): string | null; planterTime(s: number): void; swimming(): boolean; chopState(): unknown; chopNearest(): boolean; mats(): Record<string, number>; fishSpots(): { u: number; v: number; lvl: number }[]; seaLife(spawn?: string): number; learn(id: string, rank?: number): boolean; cast(id: string, mob?: number): void; refill(): void; pets(): { el: string; anim: string; hp: number; max: number; life: number; pos: number[] }[]; portalOpen(): boolean; summon(el: string): void; skills(): { ranks: Record<string, number>; points: number; order: string[]; camo: boolean; waterWalk: boolean; dark: number; combo: boolean }; crafting(): Record<string, { lvl: number; exp: number }>; minigame(): boolean; setCraftExp(id: string, exp: number): void; setGold(g: number): void; fishState(): { active: boolean; frame: string }; fishNear(): string | null; eat(id: string): void; addMat(id: string): void; attrs(): Record<string, number>; quest(): { stage: string; kills: number; dialog: boolean }; questSetKills(n: number): void; questDropBook(): void; onBench(): boolean; heroDir(): string; mount(a?: 'toggle' | 'gallop'): { riding: { kind: string; canter: boolean } | null; cd: number; dmg: boolean }; heroFrame(): string; binds(): Record<string, string>; staff(): { name: string; u: number; v: number; frame: string }[]; npcScreen(): [number, number] | null; mobScreen(id: number): [number, number] | null; heroScreen(): [number, number]; vitals(): { hp: number; hpMax: number; mana: number; manaMax: number }; craft(cmd: string, a?: unknown): unknown;
      /** quest „The Stone Face” (testy): state, liwiaDone, talkStaff (imię), forage, pickForage (indeks), coachBed, room, shop */
      sf(cmd: string, a?: unknown): unknown;
      quests(cmd?: string, a?: unknown, b?: unknown): any;
      /** północ: 'golems' – stan posągów/golemów, 'spiders' – pająki komórki, 'night' – siła nocy, 'poison' – trucizna (s) */
      north(cmd: string, a?: number): unknown;
      drops(): { id: number; kind: string; item: string | null; u: number; v: number }[]; give(id: string): boolean; dropSizes(): number[][]; exp(n: number): void; levelingUp(): boolean; cursorRing(): string;
      inv(): { eq: Record<string, string | null>; bag: (string | null)[]; hpPot: number; mpPot: number; points: number; armor: number; str: number; gold: number };
      player(): { hp: number; hpMax: number; mana: number; level: number; exp: number; kills: number; dead: boolean; arrows: number; gold: number };
    };
  }
}

const FADE = 0.25;   // s – wygaszenie przy przejściu między komórkami

const AUTOSAVE = 10;  // s
/** środek postaci nad stopami (piksele świata) – cel kamery */
const HERO_MID = 28;
/** paski HP/many nad siedzącą postacią (niższa niż stojąca: 78) */
const SIT_BARS = 60;
let loadingScreen: LoadingScreen;

/** krótkie wygaszenie ekranu (przejście bez wczytywania, np. drzwi budynku) */
const fader = (() => {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .16s linear;z-index:40';
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  return {
    async out() { if (!d.isConnected) document.body.append(d); d.style.opacity = '1'; await wait(170); },
    async in() { d.style.opacity = '0'; await wait(170); },
  };
})();

const itemName = (id: string) => ITEMS[id]?.name ?? id;
/** poziomy widocznego ekwipunku z zapisu (przed utworzeniem kontrolera) */
function invGear(c: SavedChar) {
  const inv = sanitizeInventory(c.inv, c.cls, c.race);
  const t = (s: keyof typeof inv.eq) => (inv.eq[s] ? ITEMS[inv.eq[s]!].tier : 0);
  return { weapon: t('weapon'), shield: t('shield'), armor: t('armor'), legs: t('legs'), helm: t('helm'), boots: t('boots'), gloves: !inv.eq.gloves ? 0 : ITEMS[inv.eq.gloves].race === 'minotaur' ? ITEMS[inv.eq.gloves].tier : 1, wkind: !inv.eq.weapon ? undefined : ITEMS[inv.eq.weapon].staff ? 'staff' as const : ITEMS[inv.eq.weapon].blunt ? 'mace' as const : ITEMS[inv.eq.weapon].bow ? 'bow' as const : 'sword' as const };
}

const TO_MENU_KEY = 'glastemia.toMenu';

/** arkusze NPC i potworów wczytywane w tle od otwarcia menu */
let packsP: Promise<void> = Promise.resolve();

async function main() {
  TextureStyle.defaultOptions.scaleMode = 'nearest';
  const app = new Application();
  await app.init({ resizeTo: window, background: '#06081a', roundPixels: true, antialias: false, preference: 'webgl' });   // woda: shader GLSL
  document.body.appendChild(app.canvas);

  // menu na tle nieba; dane świata wczytują się w tle
  const sky = new Sky();
  app.stage.addChild(sky.view);
  let tm = 0;
  const menuTick = (tk: { deltaMS: number }) => {
    tm += tk.deltaMS / 1000;
    sky.resize(app.screen.width, app.screen.height);
    sky.update(tm, tm * 18, tm * 5, 3);
  };
  app.ticker.add(menuTick);
  const assetsP = loadAssets();
  assetsP.catch(() => undefined);
  // konto na serwerze, gdy gra zna jego adres (src/net/online.ts); po przeładowaniu strony sesja karty wraca
  const srv = serverUrl(), store = new GameStore(srv ? new Account(srv) : null);
  const back = store.account?.hasToken ? store.account.load().catch(() => undefined) : null;
  document.body.classList.add('in-menu');
  loadingScreen = new LoadingScreen();
  let started = false;
  await loadArtManifest();
  // czcionka gry (Fira Sans Condensed) przed pierwszymi napisami Pixi
  // NPC i potwory (ok. 250 plików) nie są potrzebne w menu – wczytują się w tle, czeka na nie dopiero wejście do gry
  const dollP = Promise.all([loadDoll(), loadHeroActions()]);
  packsP = dollP.then(() => Promise.all([loadNpcPack(), loadWolfPack(), loadStripPacks()])).then(() => undefined);
  packsP.catch(() => undefined);
  // pliki miasta (tam zaczynają nowe postacie) do pamięci podręcznej, gdy gracz jest jeszcze w menu
  void Promise.all([packsP, assetsP]).then(([, a]) => { const s = a.world.start, c = a.world.cells.find((x) => x.cx === s.cx && x.cy === s.cy); if (c && !started) prefetchCell(c, 0); }).catch(() => undefined);
  await Promise.all([dollP, document.fonts.load("500 16px UI").catch(() => [])]);
  const menu = createMenu(store, (c) => {
    if (started) return;
    started = true;
    menu.hide();
    loadingScreen.show('Loading the world');
    void (async () => {
      try {
        const assets = await assetsP;
        app.ticker.remove(menuTick);
        await runGame(app, assets, sky, c, store);
        document.body.classList.remove('in-menu');
        await loadingScreen.hide();
        window.__ready = true;          // gra gotowa dopiero po zniknięciu ekranu wczytywania
      } catch (err) {
        console.error(err);
        document.body.insertAdjacentHTML('beforeend', `<pre class="fatal">The game failed to start:\n${String(err)}</pre>`);
      } finally {
        await loadingScreen.hide();
      }
    })();
  }, invGear);
  window.__menu = menu;
  // „Exit to menu” w grze: zapis i przeładowanie strony z flagą – menu otwiera się od razu na wyborze postaci
  let toSelect = false;
  try { toSelect = sessionStorage.getItem(TO_MENU_KEY) === '1'; sessionStorage.removeItem(TO_MENU_KEY); } catch { /* brak pamięci sesji */ }
  await back;
  menu.show(toSelect && (!store.account?.hasToken || store.online));
}

async function runGame(app: Application, assets: Assets, sky: Sky, char: SavedChar, store: GameStore) {
  const info = assets.world;
  const atlas = new Atlas(assets.sprites, info.frames);
  const world = new World(info, atlas);
  // tekstury nowych komórek wysyłane na GPU zawczasu, po jednej na klatkę (bez zacięcia przy pierwszym rysowaniu)
  const texSys = (app.renderer as unknown as { texture?: { initSource?: (s: unknown) => void } }).texture;
  if (texSys?.initSource) world.uploader = (src) => texSys.initSource!(src);

  // świat w pikselach obrazu bieżącej komórki (skalowany kamerą); osobna grupa renderowania – ruch kamery to jedna macierz,
  // bez przeliczania transformacji tysięcy sprite'ów co klatkę (dawniej zacięcia przy murach miasta)
  const stage = new Container({ isRenderGroup: true });
  const spin = new Container();      // obrót widoku: krótki „skręt kamery” wokół środka ekranu
  spin.addChild(stage);
  app.stage.addChild(spin);
  // świat w kontenerze nocy (filtr Przesmyku Cieni); poświata potworów (oczy i runy golemów, jad pająków) nad nim –
  // nocny filtr jej nie przyciemnia
  const nightBox = new Container();
  nightBox.addChild(world.view);
  stage.addChild(nightBox);
  const glowLayer = new Container();
  stage.addChild(glowLayer);
  const night = new Night(nightBox);
  // lekka mgła na północy (nad światem, pod filtrem nocy) – tam, gdzie noc
  const mist = new Mist();
  nightBox.addChild(mist.view);

  const start = info.start;
  /** odrodzenie po śmierci – przy drzwiach katedry (starsze world.json: punkt startu) */
  const respawnAt = info.respawn ?? start;
  // zapis sprzed powiększenia mapy (bez `map`): krainy odsunęły się od miasta o komórkę
  const pos = char.pos ? migratePlace(char.pos, char.map, world.size) : start;
  // minotaur: gotowe arkusze z generatora (rogi i zestaw: topór – wojownik, łuk – łowca; przebarwiane wg przedmiotów i sierści),
  // pozostali – paper doll
  const mino = char.race === 'minotaur', minoF = char.look.gender === 'female';
  const minoLook = { fur: char.look.fur, horns: char.look.horns, eyes: char.look.eyes, loin: char.look.loin, scar: char.look.scar, kit: minoKit(char.cls), cls: char.cls };
  const packOf = () => (isPackRace(char.race) ? { race: char.race, cls: char.cls, gender: char.look.gender, kind: char.look.kind, mane: char.look.mane, maneColor: char.look.maneColor } : null);
  let pack = packOf();
  await Promise.all([packsP, world.center(pos.cx, pos.cy), loadMinotaur(false, GORM_LOOK), loadPack(CLARA_LOOK, true).catch((e) => console.warn('Clara: brak grafik', e)), info.tornemia ? loadCityFolk().catch((e) => console.warn('Tornemia: brak postaci', e)) : null, pack ? loadPack(pack) : mino ? loadMinotaur(minoF, minoLook) : prepareLook(lookOf(char))]);
  // postać gracza: paper doll (8 kierunków, wymienne wyposażenie); bez paczki grafik – dawny generator
  const heroSheet = (gear: ReturnType<typeof invGear>) => (pack ? packSheet(pack, gear) : mino ? minotaurSheet(minoF, gear, minoLook)
    : dollReady() ? playerSheet(lookOf(char), gear) : new CharSheet({ ...legacyLook(char), gear }));
  const sheet = heroSheet(invGear(char));
  const hero = new Hero(atlas, world.layer, [pos.u, pos.v], sheet);
  // ratunek: postać zapisana w miejscu bez przejścia (np. dawny błąd uniku na granicy komórek wyrzucał ją za krawędź
  // świata) – najbliższy przechodni punkt w promieniu 480 tekseli, a gdy go nie ma – punkt startu w mieście
  {
    const g = world.grid, free = (u: number, v: number) => g.cellH(...g.cellOf(u, v)) > 0;
    if (!world.inInterior && !free(hero.u, hero.v)) {
      let best: [number, number] | null = null;
      for (let r = 4; r <= 480 && !best; r += 4) {
        for (let a = 0; a < 64 && !best; a++) {
          const u = hero.u + Math.cos((a / 64) * Math.PI * 2) * r, v = hero.v + Math.sin((a / 64) * Math.PI * 2) * r;
          if (u >= 0 && v >= 0 && u < world.size && v < world.size && free(u, v)) best = [u, v];
        }
      }
      if (best) hero.teleport(best);
      else if (world.cx === start.cx && world.cy === start.cy) hero.teleport([start.u, start.v]);
    }
  }
  const effects = new Effects(world.layer);
  // czary czarodzieja z paczki (osie czasu, efekty, pociski)
  const spellFx = new SpellFx(world.layer);
  if (kitOf(char.cls) === 'wizard' || kitOf(char.cls) === 'darkknight') await spellFx.load();
  // animacja zdobycia poziomu (paczka levelup_komplet) – dla każdej postaci
  const levelFx = await loadLevelUp();
  // kółko przy kursorze: rzucanie czaru / czas do następnego ciosu LPM
  const cursorRing = new CursorRing();

  // kontury zasłoniętych postaci (nad światem, pod chmurami nie – widoczne zawsze)
  const xray = new Xray(app.renderer, world);
  // mgła na krańcu świata (src/render/fog.ts)
  const fog = new FogBank(world);
  // kruki nad klifem Meadows i górami północy (src/render/ravens.ts)
  const ravens = new Ravens(world);
  stage.addChild(xray.overlay);
  const heroXray = { view: hero.view, body: hero.body, frame: () => hero.frameName, kind: 'hero' as const, source: sheet as FrameSource };
  xray.add(heroXray);
  const occBuf: Item[] = [];
  const heroLabel = nameLabel(char.name, 0xb9f78a);
  hero.view.addChild(heroLabel);

  // portale: przed drzwiami sklepu (miasto) i wyjście ze sklepu (wnętrze)
  // wnętrza (sklep, karczma): portal przed drzwiami w mieście i portal wyjścia w środku
  interface Door { key: string; it: InteriorInfo; cell: { cx: number; cy: number }; door: CellPos; back: [number, number]; enter: Portal; exit: Portal }
  const doors: Door[] = Object.entries(info.interiors ?? {}).flatMap(([key, it]) => {
    const cell = world.interiorCell(key);
    // drzwi we wnętrzu nadrzędnym (schody na piętro karczmy): komórka tego wnętrza
    const pc = it.parent ? world.interiorCell(it.parent) : null;
    const door = pc && it.door ? { ...it.door, cx: pc.cx, cy: pc.cy } : it.door ?? (key === 'shop' ? info.shop : undefined);
    if (!cell || !door) return [];
    // poświata wejścia głębiej – w otwartych drzwiach (sklep: drzwi od +u, karczma: od +v); punkt wejścia bez zmian
    const enter = new Portal(door.u, door.v, it.dungeon && key !== 'ghostship' ? 16 : undefined);
    if (it.dungeon) { if (key === 'cave1') enter.dv = -8; } else if (!it.parent && it.back && it.back[1] > it.back[0]) enter.dv = -13; else enter.du = -13;   // wrak: portal na brzegu wysepki, bez przesunięcia
    return [{ key, it, cell, door, back: it.back ?? [22, 6], enter, exit: new Portal(it.exit[0], it.exit[1], it.dungeon ? 16 : undefined) }];
  });
  const curDoor = () => doors.find((d) => d.cell.cx === world.cx && d.cell.cy === world.cy) ?? null;
  const exitPos = (d: Door) => ({ cx: d.door.cx, cy: d.door.cy, u: d.door.u + d.back[0], v: d.door.v + d.back[1] });
  /** wyjście na świat (z piętra karczmy – przez karczmę): do zapisu pozycji */
  const outPos = (d: Door) => { let o = d; while (o.it.parent) { const p = doors.find((k) => k.key === o.it.parent); if (!p) break; o = p; } return exitPos(o); };
  let npc: Npc | null = null;
  /** pozostali NPC wnętrza (karczmarka, bard) */
  /** znak zadania nad Odrikiem i przywódcami ras (questTick) */
  let addAllyMark: (name: string, view: Container, tall: () => number) => void = () => {};
  let staff: { n: Npc; t: Parameters<Xray["add"]>[0]; shoutT?: number; shoutI?: number }[] = [];

  const bridge: GameBridge = {
    speed: 1,
    ring(color) { effects.ring(color); },
    bindOptions(key) {
      const opts: ReturnType<GameBridge['bindOptions']> = [];
      for (const a of classActions(char.cls, char.race)) {
        if (combat && !combat.known(a)) continue;              // nienauczone umiejętności – w drzewku (N)
        const d = combat?.actionDef(a);
        if (d) opts.push({ action: a, name: d.name, icon: d.icon, hud: d.hud, current: binds[key] === a });
      }
      // broń z plecaka i założona – szybka zmiana broni z tacy
      const ids = new Set([invc.inv.eq.weapon, ...invc.inv.bag].filter((x): x is string => !!x && ITEMS[x]?.slot === 'weapon'));
      for (const id of ids) opts.push({ action: `item:${id}`, name: `Equip: ${ITEMS[id].name}`, icon: itemIcon(id, assets.icons), current: binds[key] === `item:${id}` });
      return opts;
    },
    bind(key, action) {
      if (action) binds[key] = action; else delete binds[key];
      refreshTray();
      savePos();
    },
    bindSkill(key, id) { if (validAction(id, char.cls, char.race) && combat?.known(id)) this.bind(key, id); },
    invClick(kind, key) {
      // przy otwartym sklepie klik w plecaku odkłada przedmiot do okna handlu
      if (shop.open && kind === 'bag') { tradeAdd(`bag:${key}`); return; }
      const bid = kind === 'bag' ? invc.inv.bag[Number(key)] : null;
      if (bid && isBalloon(bid)) { balloonClick(bid); return; }               // balon: napompuj / złóż
      if (bid && isCatapult(bid)) { catapultClick(bid); return; }             // katapulta: rozstaw / złóż
      if (bid && isBoatItem(bid)) { boatClick(bid); return; }                 // zwój łodzi: rozłóż / zwiń
      if (bid === 'sea_map') { hud.say(ghostState.map ? 'The map shows a sea route beyond the edge of the known world… The story continues soon.' : 'Strange signs and a coastline you do not know. Perhaps Mitrandus can read it.'); return; }
      if (bid === 'spyglass') { hud.float('You look out over the sea…', '#c8e0ff'); return; }
      invc.click(kind, key);
    },
    openCrafting() { craftWin.toggle(); },
    openSkillTree() { mapWin.toggle(false); logWin.toggle(false); treeWin.toggle(); },
    openMap() { treeWin.toggle(false); logWin.toggle(false); mapWin.toggle(); },
    openQuestLog() { treeWin.toggle(false); mapWin.toggle(false); logWin.toggle(); },
    stackClick(key) {
      if (shop.open) { tradeAdd(key); return; }
      const [k, id] = key.split(':');
      if (k === 'pot') combat?.drink(id as 'hp' | 'mp');
      else if (k === 'mat' && isTownScroll(id)) readTownScroll(id as ScrollId);
      else if (k === 'mat' && isFlyingPowder(id)) usePowder();
      else if (k === 'mat' && SOUL_BY_ID[id]) hud.float('Drag the soul onto an item with a free soul slot', '#c8e0ff');
      else if (k === 'mat') combat?.eat(id as MaterialId);
    },
    addPoint(a) { invc.addPoint(a); },
    itemDrop(key) { if (stashWin.open && key.startsWith('stash:')) stashMove(key); },
    soulDrop(key, target) {
      const soul = SOUL_BY_ID[key.slice(4)], at = invc.place(target);
      if (!soul || !at) return;
      const err = socketError(invc.inv, soul.id, at);
      if (err) { hud.float(err, '#ffb08a'); return; }
      const id = itemAt(invc.inv, at)!, name = ITEMS[id].name;
      confirmDlg.show({
        title: `Are you sure you want to put the ${soul.name} into the ${name}?`, info: soulText(soul[ITEMS[id].slot === 'weapon' ? 'weapon' : 'gear']),
        ok: () => {
          if (itemAt(invc.inv, at) !== id) return;                 // w międzyczasie przedmiot zmienił miejsce
          const got = invc.socket(soul.id, at);
          if (!got) return;
          // przypisanie „załóż tę broń” na tacy idzie za przedmiotem
          if (invc.inv.eq.weapon !== got[0] && !invc.inv.bag.includes(got[0])) for (const k of BIND_KEYS) if (binds[k] === `item:${got[0]}`) binds[k] = `item:${got[1]}`;
          refreshTray();
          sfx.play('coin');
          hud.say(`The ${soul.name} now lives in your ${name}.`);
          savePos();
        },
      });
    },
    reportBug() { void reportBug(); },
    exitToMenu() {
      savePos();
      try { sessionStorage.setItem(TO_MENU_KEY, '1'); } catch { /* bez pamięci sesji – menu od logowania */ }
      if (store.online) void store.account!.flush().finally(() => location.reload()); else location.reload();
    },
  };
  const hud = createHud(assets, bridge);
  // zadanie Liwii (stan w zapisie postaci)
  const quest = questFromSave(char.quests);
  /** lista zadań po lewej, dziennik i kropki na mapie – odświeżane po każdej zmianie (ustawiane niżej) */
  let trackQuests: () => void = () => undefined;
  const crafting = sanitizeCrafting(char.crafting);
  const questUi = new QuestUi({
    host: document.querySelector<HTMLElement>('#hud')!,
    state: quest,
    onAccept: () => { sfx.play('click'); hud.say(`New quest: <span style="color:#ffde78">${QUEST_TITLE}</span>. Slay zombies at the graveyard (south-west) to find the book.`); },
    onHandIn: () => {
      if (!invc.addItem(QUEST_REWARD.item)) return false;
      invc.gold += QUEST_REWARD.gold;
      invc.onChange(false);
      hud.setGold(invc.gold);
      combat!.addExp(QUEST_REWARD.exp);
      sfx.play('levelup');
      floaters.add(hero.sx, hero.sy - 44, `+${QUEST_REWARD.gold} gold, +${QUEST_REWARD.exp} exp`, '#ffd84a');
      hud.say(`Quest completed: <span style="color:#ffde78">${QUEST_TITLE}</span>. You receive ${QUEST_REWARD.gold} gold, <span style="color:#a86af0">Liwia's Ring</span> and ${QUEST_REWARD.exp} experience.`);
      return true;
    },
    onChange: () => savePos(), onTrack: () => trackQuests(),
  });
  // portret: przybliżona twarz z klatki bohatera (bez ilustracji); bez paper doll – portret z generatora
  let portrait = dollReady() || mino || pack ? faceOf(sheet as CharSheet) || portraitOf(char, invGear(char)) : portraitOf(char, invGear(char));
  let combat: PlayerCombat | null = null;
  const invc = new InventoryController(
    { race: char.race, cls: char.cls, alloc: char.alloc, level: char.level, points: char.points ?? 0, gold: char.gold, inv: char.inv },
    assets.icons, () => (combat ? combat.progress.level : char.level),
  );
  const showChar = () => hud.setCharacter({
    name: char.name, title: titleOf(char), className: CLASSES[char.cls].name, level: combat ? combat.progress.level : char.level, hpMax: invc.stats.hpMax, mpMax: invc.stats.manaMax,
    exp: combat ? combat.progress.exp : char.exp, expMax: combat ? combat.expMax() : EXP_TO_NEXT[char.level] || 1,
    gold: invc.gold, portrait,
  });
  showChar();

  // quest „The Stone Face” (po zadaniu Liwii): rozmowy w Stilden, stan w zapisie postaci (quests.stoneface)
  const sfState = stoneFaceFromSave(char.quests);
  // zadanie kanclerza Odrica: siedem ras i wspólny wróg (quests.alliance)
  const allyState = allianceFromSave(char.quests);
  const fishIds = ['fish', ...FISH.map((f) => f.id)];
  const sfCtx = () => ({ count: (id: string) => invc.inv.mats[id] ?? 0, liwiaDone: quest.stage === 'done' });
  /** bardka Ellie handluje (tytoń, lutnia) – po kwiatach */
  let ellieShop = false;
  const sfUi = new StoneFaceUi({
    host: document.querySelector<HTMLElement>('#hud')!,
    apply: (fx) => applySf(fx),
    onChange: () => savePos(), onTrack: () => trackQuests(),
  });
  /** efekty wyboru w rozmowie questu: najpierw sprawdzenie towaru, potem wykonanie wszystkich naraz */
  function applySf(fx: Effect[]): string | null {
    for (const f of fx) if ('take' in f && (invc.inv.mats[f.take] ?? 0) < (f.n ?? 1)) return `You don't have ${ITEMS[f.take]?.name ?? f.take}.`;
    for (const f of fx) {
      if ('take' in f) invc.inv.mats[f.take] -= f.n ?? 1;
      else if ('give' in f) { invc.inv.mats[f.give] = (invc.inv.mats[f.give] ?? 0) + (f.n ?? 1); floaters.add(hero.sx, hero.sy - 44, `+${f.n ?? 1} ${ITEMS[f.give]?.name ?? f.give}`, '#c89aff'); }
      else if ('gold' in f) { invc.gold += f.gold; hud.setGold(invc.gold); floaters.add(hero.sx, hero.sy - 56, `+${f.gold} gold`, '#ffd84a'); sfx.play('coin'); }
      else if ('exp' in f) { combat!.addExp(f.exp); floaters.add(hero.sx, hero.sy - 68, `+${f.exp} exp`, '#9af07a'); }
      else if ('run' in f) { const err = runQuest(f.run); if (err) return err; }
      else if ('set' in f) {
        const was = sfState.stage;
        Object.assign(sfState, f.set);
        if (was === 'none' && sfState.stage === 'active') { sfx.play('click'); hud.say(`New quest: <span style="color:#ffde78">${SF_TITLE}</span>. Ask around in Stilden about the stone face.`); }
        if (was === 'active' && sfState.stage === 'town') { sfx.play('levelup'); hud.say(`<span style="color:#ffde78">${SF_TITLE}</span>: the coachman remembers the Shadow Pass in the north. Tell Liwia.`); }
      } else if ('open' in f) {
        ellieShop = f.open === 'ellie';
        market = f.open === 'market' ? folk.folk.find((x) => x.def.shop === 'market') ?? null : null;
        openShop();
      } else if ('enter' in f) enterCoachRoom(true);
    }
    invc.onChange(false);
    return null;
  }
  // zadanie Mitrandusa „Meremor's Scroll” (src/logic/meremor.ts): zwój w katakumbach, nagroda i wejście do katedry
  const mereState = meremorFromSave(char.quests);
  /** odmowa – przy następnej rozmowie Mitrandus mówi o czym innym (i leczy), potem znów prosi */
  let mereLater = false;
  const renderMere = () => trackQuests();
  // zlecenia Walle'a i Gorma (src/logic/jobs.ts), dziennik (J) i odkryta mapa
  const jobs = jobsFromSave(char.quests), questLog = logFromSave(char.quests), explored = exploredFromSave(char.quests);
  const jobCtx = () => ({ count: (id: string) => invc.inv.mats[id as MaterialId] ?? 0, guards: guards.guards.length });
  /** przyjęcie i oddanie zlecenia; zwraca komunikat, gdy się nie da (pełny plecak) */
  function runJob(id: JobId, done: boolean): string | null {
    if (!done) {
      if (jobs[id].stage !== 'none') return null;
      jobs[id] = { stage: 'active', n: {} };
      sfx.play('click');
      hud.say(`New quest: <span style="color:#ffde78">${JOB_TITLES[id]}</span>. Press J to open the quest log.`);
    } else {
      if (!jobReady(id, jobs, jobCtx())) return 'Not finished yet.';
      const R = jobReward(id, char.cls, char.race), gear = Object.keys(R.items).filter((x) => !isMaterial(x));
      if (invc.inv.bag.filter((x) => !x).length < gear.length) return 'Your backpack is full. Make some room first.';
      if (id === 'logs') for (const [w, n] of Object.entries(logsToGive(jobCtx().count))) invc.inv.mats[w as MaterialId] -= n;
      if (id === 'venom') invc.inv.mats.scorpion_venom--;
      jobs[id].stage = 'done';
      for (const [x, n] of Object.entries(R.items)) if (isMaterial(x)) invc.inv.mats[x] = (invc.inv.mats[x] ?? 0) + n; else invc.addItem(x);
      invc.gold += R.gold;
      hud.setGold(invc.gold);
      if (R.woodcutting) { gainCraftExp(crafting, 'woodcutting', R.woodcutting); craftWin.refresh(); }
      if (R.exp) combat!.addExp(R.exp);
      sfx.play('levelup');
      hud.say(`Quest completed: <span style="color:#ffde78">${JOB_TITLES[id]}</span>. You receive ${rewardText(R)}.`);
    }
    invc.onChange(false);
    trackQuests();
    savePos();
    return null;
  }
  /** kufel dla strażnika nr i */
  function giveAle(i: number) {
    if (jobs.ales.stage !== 'active' || jobs.ales.n[i] || !(invc.inv.mats.ale > 0)) return;
    invc.inv.mats.ale--;
    jobs.ales.n[i] = 1;
    sfx.play('potion');
    const g = guards.guards[i], L = ['To your health!', 'Now that is what I call a shift!', 'Bless you, traveller!', 'Just what I needed.'];
    floaters.say(() => [g.c.x, g.c.y - 66], 'Guard', L[i % L.length]);
    invc.onChange(false);
    trackQuests();
    savePos();
  }
  function trainWith(person: NonNullable<ReturnType<typeof folk.at>>) {
    const tr = person.def.train!;
    craftWin.show({ ids: Array.isArray(tr) ? tr : [tr], name: person.def.name, trade: person.def.shop === 'port' });
    trainerNear = person;
    floaters.say(() => [person.c.x, person.c.y - person.tall], person.def.name, folk.speak(person));
  }
  /** Dagastus: umiejętności i atrybuty od nowa (wszystkie atrybuty 1, punkty do rozdania) */
  function respec(): string | null {
    const price = BALANCE.respec.price;
    if (invc.gold < price) return `You need ${price} gold.`;
    const e = invc.respecError();
    if (e) return e;
    invc.gold -= price;
    const off = invc.respec();
    combat!.forget(startSkills(char.cls, char.race, combat!.progress.level));
    for (const k of BIND_KEYS) { const a = binds[k]; if (a && a in SKILL_DEFS && !combat!.tree.ranks[a as SkillId]) delete binds[k]; }
    hud.setGold(invc.gold);
    refreshTray();
    effects.ring(0x9a5ae0);
    sfx.play('levelup');
    hud.say(`Your road starts anew: <span style="color:#ffde78">${invc.points}</span> attribute points (I) and <span style="color:#ffde78">${combat!.tree.points}</span> skill points (N) to spend.`);
    if (off.length) hud.say(`Taken off, too demanding now: ${off.map((x) => ITEMS[x]?.name ?? x).join(', ')} (in your backpack).`);
    savePos();
    return null;
  }
  function allyRun(step: string) {
    const r = allianceStep(allyState, step);
    if (!r) return;
    if (step === 'start') { sfx.play('click'); hud.say(`New quest: <span style="color:#ffde78">${ALLIANCE_TITLE}</span>. Speak with the leaders of the seven peoples.`); }
    if (r.gold) { invc.gold += r.gold; hud.setGold(invc.gold); }
    if (r.exp) { combat!.addExp(r.exp); floaters.add(hero.sx, hero.sy - 56, `${r.gold ? `+${r.gold} gold, ` : ''}+${r.exp} exp`, '#9af07a'); sfx.play(step === 'report' ? 'levelup' : 'coin'); }
    if (step.startsWith('met:') && allMet(allyState)) hud.say(`<span style="color:#ffde78">${ALLIANCE_TITLE}</span>: you have spoken with all seven leaders. Return to Chancellor Odric.`);
    trackQuests();
  }
  /** Odric i przywódcy ras: rozmowa o sojuszu; false – zwykłe kwestie */
  function allyTalk(name: string): boolean {
    const race = leaderByName(name), dl = name === ODRIC ? odricDialog(allyState) : race ? leaderDialog(allyState, race) : null;
    if (!dl) return false;
    combat?.stand();
    hero.path = [];
    sfUi.show(dl);
    return true;
  }
  function runQuest(id: Extract<Effect, { run: unknown }>['run']): string | null {
    if (id.startsWith('job:')) {
      const [, what, job] = id.split(':');
      if (what === 'trade') { if (npc) innTrade(npc); return null; }
      if (what !== 'train') return runJob(job as JobId, what === 'done');
      const gorm = folk.folk.find((f) => f.def.name === 'Gorm the Woodcutter');
      if (gorm) trainWith(gorm);
      return null;
    }
    if (id.startsWith('ally:')) { allyRun(id.slice(5)); return null; }
    if (id === 'meremorLater') { mereLater = true; return null; }
    if (id === 'askDagastus') { askDagastus(); return null; }
    if (id === 'respec') return respec();
    if (id === 'meremorAccept' && mereState.stage === 'none') {
      mereState.stage = 'active';
      sfx.play('click');
      hud.say(`New quest: <span style="color:#ffde78">${MEREMOR_TITLE}</span>. Search the Sunken Halls, below the graveyard crypt.`);
    } else if (id === 'meremorDone' && mereState.stage === 'scroll') {
      const R = BALANCE.meremor;
      mereState.stage = 'done';
      invc.gold += R.gold;
      hud.setGold(invc.gold);
      invc.inv.mats.town_scroll = (invc.inv.mats.town_scroll ?? 0) + R.scrolls;
      combat!.addExp(R.exp);
      sfx.play('levelup');
      floaters.add(hero.sx, hero.sy - 44, `+${R.gold} gold, +${R.exp} exp, +${R.scrolls} Town Scrolls`, '#ffd84a');
      hud.say(`Quest completed: <span style="color:#ffde78">${MEREMOR_TITLE}</span>. You receive ${R.gold} gold, ${R.exp} experience and ${R.scrolls} Town Scrolls. The doors of the cathedral are open to you.`);
    }
    renderMere();
    savePos();
    return null;
  }
  /** zwój Meremora w skrzyni na końcu Sunken Halls (także gdy skrzynia była już otwarta) */
  function takeMeremor(anim: number) {
    if (mereState.stage !== 'active') return;
    mereState.stage = 'scroll';
    world.setAnim(anim, 1);
    sfx.play('coin');
    floaters.add(hero.sx, hero.sy - 60, "Meremor's Scroll", '#c89aff', true);
    hud.say(`<span style="color:#c89aff">You found Meremor's scroll!</span> Bring it to Mitrandus in Stilden.`);
    renderMere();
    savePos();
  }

  /** rozmowa w ramach questu; false – postać nie ma nic do powiedzenia o zadaniu */
  function sfTalk(who: SfWho): boolean {
    const dl = sfDialog(sfState, who, sfCtx(), fishIds);
    if (!dl) return false;
    combat?.stand();
    hero.path = [];
    sfUi.show(dl);
    return true;
  }

  // walka: potwory, liczby obrażeń, gracz
  const mobs = new MobManager(world, atlas);
  mobs.glowLayer = glowLayer;
  const floaters = new Floaters(document.querySelector<HTMLElement>('#hud')!);
  combat = new PlayerCombat(char, {
    world, hero, mobs, hud, floaters, effects, layer: world.layer, icons: assets.icons, spells: spellFx,
    aim: () => lockedAim() ?? aimPoint(), shake: (t, amp) => camera.shake(t, amp), airHit: (n) => balloonHit(n),
    moveTo: (u, v) => goToWorld(u, v, false),
    // po śmierci: okienko z przyciskiem „Respawn” – dopiero po kliknięciu odrodzenie przy drzwiach katedry
    onDeath: () => respawnWin.show(),
    onLevelUp: () => { hero.levelUp(levelFx); if (combat!.progress.level === BALANCE.mount.level && mountOf(char.race)) hud.say(`You can now ride a ${mountOf(char.race)} – press G.`); showChar(); hud.setInventory(invc.view()); savePos(); online?.sendInfo(invc.gear(), combat!.progress.level); },
    onKill: (m) => {
      if (m.kind === 'pirate_ship') {                                      // skarb z ładowni – od razu do sakiewki, reszta tonie
        invc.gold += BALANCE.pirates.gold; hud.setGold(invc.gold); invc.onChange(false);
        floaters.add(hero.sx, hero.sy - 56, `+${BALANCE.pirates.gold} gold`, '#ffd84a'); sfx.play('coin');
        hud.say('<span style="color:#ffde78">The pirate ship sinks! Its treasure is yours.</span>');
      }
      if (isSeaMob(m.kind)) return;                                        // tonie – bez łupu
      killed(m, rollLoot(m.kind, invc.stats.luck, lootRng));
    },
  }, invc);
  combat.more.arc.onPortal = () => toTown((name) => `The portal carries you to <span style="color:#ffde78">${name}</span>.`);
  /** zabity potwór: zadania i łup; roll null – łup rozdziela serwer (wspólny świat) */
  function killed(m: { kind: Mob['kind']; pos: Vec }, roll: LootRoll | null) {
      // zadanie Liwii: zombie zabite na cmentarzysku; z 10. wypada księga (raz – dopóki leży na ziemi, nie wypada druga)
      const job = jobKill(jobs, m.kind, m.pos);
      if (job !== null) { if (job) hud.float(job, '#ffde78'); trackQuests(); }
      const cem = info.cemetery;
      const onCem = !!cem && m.kind === 'zombie' && m.pos[0] > cem.u0 - 80 && m.pos[0] < cem.u1 + 80 && m.pos[1] > cem.v0 - 80 && m.pos[1] < cem.v1 + 80;
      const book = onCem && questKill(quest) && !loot.drops.some((d) => d.kind === 'quest');
      if (onCem) questUi.renderTracker();
      const quest1 = book ? "Liwia's Magic Book" : undefined;
      if (roll || quest1) loot.spawn(m.pos, { ...(roll ?? { gold: 0, hpPot: false, mpPot: false, item: null }), quest: quest1 });
      if (book) hud.say('<span style="color:#c89aff">The zombie dropped Liwia\'s Magic Book!</span>');
  }
  function respawn() {
    if (!combat!.dead || respawning) return;
    respawning = true;
    respawnWin.hide();
    const lost = deathPenalty(combat!.gold);
    combat!.gold -= lost;
    hud.setGold(combat!.gold);
    void jump(respawnAt.cx, respawnAt.cy, [respawnAt.u, respawnAt.v]).then(() => {
      combat!.revive();
      respawning = false;
      savePos();
      hud.say(lost ? `You respawn at the cathedral. You lose ${lost} gold.` : 'You respawn at the cathedral.');
    });
  }
  let respawning = false;
  /** wspólny świat: połączenie z serwerem (null – gra solo); tworzone na końcu, gdy świat już stoi */
  let online: Online | null = null;
  let others: OtherPlayers | null = null;
  const respawnWin = new RespawnWindow(document.querySelector<HTMLElement>('#hud')!, () => respawn());
  // przypisania akcji do myszy i tacy (zapis postaci)
  const binds: Binds = sanitizeBinds(char.binds, char.cls, char.race);
  function slotDef(a: ActionId) {
    if (a.startsWith('item:')) {
      const id = a.slice(5), it = ITEMS[id];
      return it ? { key: '', icon: itemIcon(id, assets.icons), name: it.name, desc: 'Equip this weapon from your backpack.' } : null;
    }
    return combat!.actionDef(a);
  }
  function refreshTray() {
    const defs: Partial<Record<BindKey, ReturnType<typeof slotDef>>> = {};
    for (const k of BIND_KEYS) { const a = binds[k]; defs[k] = a ? slotDef(a) : null; }
    hud.setSlots(defs);
  }
  refreshTray();
  const lootRng = seeded(Date.now() & 0xfffff);
  const loot = new LootManager(world, world.layer, (kind, item) =>
    kind === 'quest' ? ICON_BOOK : kind === 'gold' ? ICONS2.gold : kind === 'hp' ? assets.icons.icon_hp : kind === 'mp' ? assets.icons.icon_mp : itemIcon(item!, assets.icons));
  await loot.preload([ICON_BOOK, ICONS2.gold, assets.icons.icon_hp, assets.icons.icon_mp, ...Object.keys(ITEMS).map((id) => itemIcon(id, assets.icons))]);
  // zmiany ekwipunku i punktów: statystyki, panel, wygląd postaci
  const gearKey = () => JSON.stringify(invc.gear());
  let lastGear = gearKey();
  invc.onChange = () => {
    combat!.clampVitals();
    bridge.speed = invc.stats.speed;
    hud.setInventory(invc.view());
    showChar();
    const g = gearKey();
    if (g !== lastGear) {
      lastGear = g;
      online?.sendInfo(invc.gear(), combat!.progress.level);
      redrawHero();
    }
  };
  /** nowy arkusz bohatera: po zmianie wyposażenia albo fryzury */
  function redrawHero() {
      const old = hero.sheet as CharSheet;
      const ns = heroSheet(invc.gear());
      hero.sheet = ns;
      hud.setHeroSheet(ns);
      heroXray.source = ns;
      old.destroy();
      portrait = dollReady() || mino || pack ? faceOf(ns) || portraitOf(char, invc.gear()) : portraitOf(char, invc.gear());          // hełm widać też na portrecie
      showChar();
  }
  invc.onMessage = (msg) => hud.float(msg, '#ffb08a');
  // umiejętności rzemieślnicze: okno (K) i nauka u trenerów
  const craftWin = new CraftingWindow(document.querySelector<HTMLElement>('#hud')!, () => ({ crafting, gold: invc.gold }), (id) => {
    const w = { gold: invc.gold };
    const err = trainCraft(crafting, id, w);
    invc.gold = w.gold;
    craftWin.message = err ?? `You learned ${CRAFT_NAMES[id]} level ${crafting[id].lvl}!`;
    sfx.play(err ? 'click' : 'levelup');
    if (!err) { floaters.add(hero.sx, hero.sy - 90, `${CRAFT_NAMES[id]} level ${crafting[id].lvl}!`, '#ffe27a', true); invc.onChange(false); savePos(); }
    craftWin.refresh();
  });

  // Loftus w Tornemii: wyjęcie duszy z przedmiotu, darmowy powrót do Stilden
  let loftusNear: Parameters<typeof talk>[0] | null = null;
  const loftusWin: LoftusWindow = new LoftusWindow(document.querySelector<HTMLElement>('#hud')!, () => ({ inv: invc.inv, gold: invc.gold }), (id) => itemIcon(id, assets.icons), {
    extract: (r) => confirmDlg.show({
      title: `Remove the ${SOUL_BY_ID[r.soul].name} from the ${ITEMS[r.item].name}?`, info: `Loftus asks ${BALANCE.souls.extract.toLocaleString('en-US')} gold. The soul returns to your backpack.`,
      ok: () => {
        if (itemAt(invc.inv, r.at) !== r.item) return;
        const err = invc.extract(r.soul, r.at);
        loftusWin.ok = !err;
        loftusWin.message = err ?? `The ${SOUL_BY_ID[r.soul].name} is free.`;
        if (!err) {
          const now = itemAt(invc.inv, r.at)!;                          // przypisanie broni na tacy idzie za przedmiotem
          if (invc.inv.eq.weapon !== r.item && !invc.inv.bag.includes(r.item)) for (const k of BIND_KEYS) if (binds[k] === `item:${r.item}`) binds[k] = `item:${now}`;
          refreshTray();
          sfx.play('coin');
          savePos();
        }
        loftusWin.refresh();
      },
    }),
    home: () => toTown((name) => `Loftus whispers a word and the city fades. You are back in <span style="color:#ffde78">${name}</span>.`),
  });

  // drzewko umiejętności (N) i mapa świata (M)
  const treeWin = new SkillTreeWindow(document.querySelector<HTMLElement>('#hud')!, () => ({ cls: char.cls, race: char.race, className: CLASSES[char.cls].name, level: combat!.progress.level, state: combat!.tree, icon: (id) => skillIcon(id, assets.icons), bindable: (id) => validAction(id, char.cls, char.race) && combat!.known(id) }), learnSkill);
  function learnSkill(id: NodeId): boolean {
    if (!combat!.learnSkill(id)) return false;
    const key = combat!.skills.some((s) => s.id === id) ? autoBind(binds, id as SkillId) : null;
    if (key) hud.say(`${nodeInfo(id).name} is on key ${key}.`);
    refreshTray();
    savePos();
    return true;
  }
  const mapWin = new WorldMapWindow(document.querySelector<HTMLElement>('#hud')!, () => {
    const C = world.size, d = curDoor(), o = d ? outPos(d) : null;
    const at: [number, number] = o ? [o.cx * C + o.u, o.cy * C + o.v] : [world.cx * C + hero.u, world.cy * C + hero.v], area = areaOf(info, at);
    return {
      area, rot: world.rot, here: world.name,
      hero: at,
      regions: mapRegions(info, area), places: mapPlaces(info, area), explored,
      quests: entries().filter((q) => !q.done).flatMap((q) => q.spots.map((p) => ({ title: q.title, g: worldSpot(p) }))).filter((q) => areaOf(info, q.g) === area),
    };
  }, (n, f) => hud.tip(n, f));
  const logWin = new QuestLogWindow(document.querySelector<HTMLElement>('#hud')!, { entries: () => entries(), log: questLog, onChange: () => { trackQuests(); savePos(); } });
  const tracker = new QuestTracker(document.querySelector<HTMLElement>('#hud')!);

  // sklep: okno handlu u kupca
  let shopMsg = '';
  /** straganiarka, u której otwarty jest handel (null – kupiec Mailo) */
  let market: NonNullable<ReturnType<typeof folk.at>> | null = null;
  /** trener, u którego otwarte jest okno nauki */
  let trainerNear: NonNullable<ReturnType<typeof folk.at>> | null = null;
  /** okno handlu: klucze przedmiotów odłożonych do sprzedaży (bag:i, pot:hp, mat:fish – 1 sztuka na wpis) */
  let tradeKeys: string[] = [];
  /** koszyk: id ofert odłożonych do kupna (1 sztuka na wpis) */
  let cartKeys: string[] = [];
  // stylistka Clara: nowa fryzura i kolor włosów za złoto (wynik zapisuje i sprawdza serwer – logic/guard.ts)
  let stylistNear: Parameters<typeof talk>[0] | null = null;
  const stylistWin = new StylistWindow(document.querySelector<HTMLElement>('#hud')!, () => ({ race: char.race, cls: char.cls, look: char.look, gear: invc.gear(), gold: invc.gold }), (l) => void newHair(l));
  async function newHair(l: Look) {
    const look = restyle(char.race, char.look, l), price = BALANCE.stylist.price;
    if (sameHair(look, char.look) || invc.gold < price || stylistWin.busy) return;
    stylistWin.busy = true;
    try {
      // grafiki nowej fryzury najpierw – bez nich nie bierzemy złota
      if (pack) await loadPack({ ...pack, mane: look.mane, maneColor: look.maneColor }); else await prepareLook(lookOf({ ...char, look }));
      if (invc.gold < price) return;
      invc.gold -= price;
      char.look = look;
      pack = packOf();
      redrawHero();
      hud.setInventory(invc.view());
      online?.sendInfo(invc.gear(), combat!.progress.level, look);
      sfx.play('coin');
      stylistWin.message = 'There! You look wonderful.';
      hud.say('There! You look wonderful.', 'Clara');
      savePos();
    } catch (e) { console.warn('Fryzura niedostępna', e); stylistWin.message = 'Something went wrong. Please try again.'; } finally { stylistWin.busy = false; stylistWin.refresh(); }
  }
  craftWin.onTrade = () => { if (!trainerNear) return; market = trainerNear; craftWin.hide(); openShop(); };
  /** otwarty jest handel z karczmarzem (ale) */
  let innShop = false;
  const offersNow = () => (innShop ? INN : ellieShop ? ELLIE : market?.def.shop === 'port' ? PORT_OFFERS : market ? STALLS[market.def.shop ?? ''] ?? MARKET : cityStock() ?? OFFERS);
  /** towar sklepu w Tornemii: wyposażenie tylko dla klasy i rasy gracza */
  const cityStock = () => {
    const s = world.inInterior ? curDoor()?.it.stock : undefined;
    return s && STOCK[s].filter((o) => !o.item || classOk(ITEMS[o.item], char.cls, char.race));
  };
  /** dołożenie n sztuk towaru do koszyka (przeciągnięcie, klik; ilość z okienka) */
  const cartAdd = (id: string, n = 1) => {
    if (!shop.open) return;
    let added = 0;
    while (added < n && canAddToCart(cartKeys, id, offersNow())) { cartKeys.push(id); added++; }
    shopMsg = added ? '' : new Set(cartKeys).size >= CART_SLOTS ? 'The basket is full.' : '';
    if (added) sfx.play('click');
    shop.render(shopState());
  };
  /** wpisy, które nadal istnieją w plecaku (po założeniu / zjedzeniu przedmiotu znikają z okna handlu) */
  const validTrade = (keys: string[]) => keys.reduce<string[]>((acc, k) => (canAddToTrade(invc.inv, acc, k) ? [...acc, k] : acc), []);
  /** dołożenie przedmiotu (przeciągnięcie albo klik w plecaku przy otwartym sklepie) */
  const tradeAdd = (key: string, n = 1) => {
    if (!shop.open) return;
    let added = 0;
    while (added < n && canAddToTrade(invc.inv, tradeKeys, key)) { tradeKeys.push(key); added++; }
    shopMsg = added ? '' : new Set(tradeKeys).size >= TRADE_SLOTS ? 'The trade window is full.' : '';
    if (added) sfx.play('click');
    shop.render(shopState());
  };
  /** okno handlu ma własną listę przedmiotów bohatera – ekwipunek się nie otwiera */
  const openShop = (inn = false) => {
    innShop = inn;
    shopMsg = ''; tradeKeys = []; cartKeys = [];
    shop.show(shopState());
  };
  const closeShop = () => {
    if (!shop.open) return;
    shop.hide(); market = null; ellieShop = false; innShop = false; tradeKeys = []; cartKeys = [];
  };
  const shopState = (): ShopState => {
    const c = combat!;
    const offers = offersNow();
    const row = (o: (typeof offers)[number]) => {
      const wrongCls = !!o.cls && o.cls !== kitOf(char.cls);   // strzały: łowca i bard (kusza)
      return {
        key: o.id, name: o.name, price: o.price, note: wrongCls ? 'Hunters and Bards only' : o.desc,
        icon: o.arrows ? ICONS.arrows : o.pot ? assets.icons[o.pot === 'hp' ? 'icon_hp' : 'icon_mp'] : itemIcon(o.item ?? o.mat!, assets.icons), color: o.item ? RARITY_COLOR(ITEMS[o.item]) : o.mat ? '#d8c8a8' : undefined,
        disabled: wrongCls, count: o.arrows && kitOf(char.cls) === 'hunter' ? c.arrows : o.mat ? invc.inv.mats[o.mat] : undefined,
      };
    };
    const buy = offers.map((o) => ({ ...row(o), stack: stackOffer(o), max: CART_MAX }));
    cartKeys = cartKeys.filter((id) => offers.some((o) => o.id === id));
    const cart: ShopRow[] = groupKeys(cartKeys).map(([id, n]) => ({ ...row(offers.find((o) => o.id === id)!), count: n }));
    tradeKeys = validTrade(tradeKeys);
    /** wiersz przedmiotu bohatera (klucz bag:i / pot:hp / mat:fish), have – sztuk w plecaku */
    const ownRow = (key: string, have = 1): ShopRow => {
      const [k, v] = key.split(':');
      const base = k === 'bag' ? (() => { const id = invc.inv.bag[Number(v)]!; return { name: ITEMS[id].name, price: sellPrice(id), icon: itemIcon(id, assets.icons), color: RARITY_COLOR(ITEMS[id]) }; })()
        : k === 'pot' ? { name: v === 'hp' ? 'Health Potion' : 'Mana Potion', price: potionSellPrice(), icon: assets.icons[v === 'hp' ? 'icon_hp' : 'icon_mp'], color: v === 'hp' ? '#ff8a8a' : '#8ab0ff' }
          : { name: ITEMS[v].name, price: tradePrice(invc.inv, key), icon: itemIcon(v, assets.icons), color: '#d8c8a8' };
      const left = have - tradeKeys.filter((t) => t === key).length;
      return { key, ...base, count: k === 'bag' ? undefined : left, stack: k !== 'bag', max: left };
    };
    const own: ShopRow[] = [];
    invc.inv.bag.forEach((id, i) => { if (id && !tradeKeys.includes(`bag:${i}`)) own.push(ownRow(`bag:${i}`)); });
    if (invc.inv.hpPot) own.push(ownRow('pot:hp', invc.inv.hpPot));
    if (invc.inv.mpPot) own.push(ownRow('pot:mp', invc.inv.mpPot));
    for (const [m, n] of Object.entries(invc.inv.mats)) if (n > 0) own.push(ownRow(`mat:${m}`, n));
    const trade: ShopRow[] = groupKeys(tradeKeys).map(([key, n]) => ({ ...ownRow(key), count: n }));
    return { gold: invc.gold, buy, own: own.filter((r) => r.count == null || r.count > 0), cart, cartSlots: CART_SLOTS, cartTotal: cartTotal(cartKeys, offers), trade, slots: TRADE_SLOTS, total: tradeTotal(invc.inv, tradeKeys), message: shopMsg, ...(innShop ? { title: npc?.name ?? 'Innkeeper', greet: 'One mug of ale, 20 gold. The guards on the walls would drink a barrel!' } : ellieShop ? { title: 'Ellie the Bard', greet: 'Tobacco for the pipe, or a lute for a true bard? Do not tell Hanka.' } : market?.def.shop === 'port' ? { title: `${market.def.name} – Ship Supplies`, greet: 'Tar for the seams, rope for the rigging. Nails you get from Golin.' } : market ? { title: `${market.def.name} the Grocer`, greet: 'Apples, potatoes, fresh fish, bread, flowers and empty bottles – the best on the square!' } : cityStock() && npc ? { title: npc.name, greet: curDoor()!.it.lines?.[0] ?? 'Welcome to Tornemia.' } : {}) };
  };
  const trade = (fn: (w: { gold: number; arrows: number; inv: typeof invc.inv; cls: typeof char.cls }) => string | null) => {
    const w = { gold: invc.gold, arrows: combat!.arrows, inv: invc.inv, cls: char.cls };
    const err = fn(w);
    shopMsg = err ?? '';
    sfx.play(err ? 'click' : 'coin');
    invc.gold = w.gold;
    combat!.arrows = w.arrows;
    invc.onChange(false);
    shop.render(shopState());
    if (!err) savePos();
  };
  // gry karczemne: statystyki postaci (ranking) i okno Tavern Siege (wyzwanie Stridera)
  const tv0 = (char.tavern ?? {}) as Partial<TavernStats>;
  const tavernStats: TavernStats = { games: Math.max(0, (tv0.games ?? 0) | 0), wins: Math.max(0, (tv0.wins ?? 0) | 0), losses: Math.max(0, (tv0.losses ?? 0) | 0) };
  const siege = new TavernSiegeWindow(document.body, {
    playerName: char.name,
    get level() { return combat?.progress.level ?? 1; },
    gold: () => invc.gold,
    pay: (n) => { if (invc.gold < n) return false; invc.gold -= n; invc.onChange(false); savePos(); return true; },
    win: (n) => { invc.gold += n; invc.onChange(false); },
    stats: () => tavernStats,
    result: (won) => { tavernStats.games++; if (won) tavernStats.wins++; else tavernStats.losses++; savePos(); },
    sfx: (n) => sfx.play(n as Parameters<typeof sfx.play>[0]),
    sample: (n, gain = 1) => { sfx.sample(n as Parameters<typeof sfx.sample>[0], gain, 0, true); },
    portrait: () => portrait,
    foePortrait: () => { const sh = npcSheet('strider'); return (sh && faceOf(sh as unknown as CharSheet)) || assetUrl('art/npc/npc_strider_portret.png'); },
    onClose: () => undefined,
  });
  const shop = new ShopWindow(document.querySelector<HTMLElement>('#hud')!,
    (id, n) => cartAdd(id, n),
    (id) => { cartKeys = cartKeys.filter((k) => k !== id); shopMsg = ''; shop.render(shopState()); },
    () => trade((w) => {
      const r = buyCart(w, cartKeys, offersNow());
      cartKeys = cartKeys.filter((_, i) => !r.bought.includes(i));
      return r.err;
    }),
    (key, n) => tradeAdd(key, n),
    (key) => { tradeKeys = tradeKeys.filter((k) => k !== key); shopMsg = ''; shop.render(shopState()); },
    () => trade((w) => {
      const got = sellTrade(w, validTrade(tradeKeys));
      tradeKeys = [];
      return got ? null : 'Nothing to sell.';
    }),
    () => closeShop(),
    (n, f) => hud.tip(n, f));
  let wantShop = false;

  // skrzynia przy fontannie (wspólna dla postaci z tej przeglądarki)
  const stashStore = new StashStore(store.stashStorage());
  let stashMsg = '';
  const stashState = (): StashState => {
    const s = stashStore.load();
    return {
      slots: s.items.map((id, i) => (id ? {
        key: `stash:${i}`, icon: itemIcon(id, assets.icons), color: RARITY_COLOR(ITEMS[id]),
        tip: describeItem(ITEMS[id], combat!.progress.level, char.cls) + '<br><span class="t-dim">Drag to your backpack (or click)</span>',
      } : null)),
      free: s.items.filter((x) => !x).length, message: stashMsg,
    };
  };
  /** przeniesienie między plecakiem („bag:i”) a skrzynią („stash:i”) */
  const stashMove = (key: string) => {
    const s = stashStore.load();
    const [k, v] = key.split(':');
    const err = k === 'bag' ? deposit(s, invc.inv, Number(v)) : withdraw(s, invc.inv, Number(v));
    stashMsg = err ?? '';
    if (!err) { stashStore.save(s); invc.onChange(false); savePos(); sfx.play('pickup'); }
    stashWin.render(stashState());
  };
  /** skrzynia otwiera ekwipunek obok siebie; zamknięcie skrzyni zamyka też ten ekwipunek */
  let invByStash = false;
  const openStash = () => {
    combat!.stand(); stashMsg = '';
    invByStash = !hud.inventoryRect();
    hud.showInventory(true);
    stashWin.show(stashState(), hud.inventoryRect());
  };
  const closeStash = () => {
    if (!stashWin.open) return;
    stashWin.hide();
    if (invByStash) hud.showInventory(false);
    invByStash = false;
  };
  const stashWin = new StashWindow(document.querySelector<HTMLElement>('#hud')!, stashMove, () => closeStash(), (n, f) => hud.tip(n, f));
  addEventListener('resize', () => { if (stashWin.open) stashWin.place(hud.inventoryRect()); });
  addEventListener(INV_MOVE, () => { if (stashWin.open) stashWin.place(hud.inventoryRect()); });
  let wantStash = false;
  const stashPos = info.stash ? [info.stash.cx * world.size + info.stash.u, info.stash.cy * world.size + info.stash.v] as [number, number] : null;
  const TOWN_FLOOR = 48;
  // ławki w mieście: kliknięcie – podejdź i usiądź (obok ławki, potem na siedzisko)
  const BENCH_LIFT = 19;
  const benches = [...(info.benches ?? []), ...(info.tornemia?.benches ?? [])].map((b) => ({ g: [b.cx * world.size + b.u, b.cy * world.size + b.v] as [number, number], axis: b.axis, n: b.n }));
  // miejsce do siedzenia, do którego idzie postać: g – siedzisko, side – strona podejścia, face – kierunek twarzy,
  // off – przesunięcie postaci od środka siedziska wzdłuż face, h – wysokość siedziska, front – postać przed sprite'em
  interface SeatGoal { g: [number, number]; side: [number, number]; face: [number, number]; off: number; h: number; front: boolean; dist: number }
  let wantBench: SeatGoal | null = null;
  // ścinanie drzew (siekiera w plecaku)
  const trees = new TreeManager(world, world.layer);
  /** półolbrzym: wyrywanie i rzucanie drzewami */
  const up = new Uproot(world, atlas, hero, trees);
  const planters = new PlanterManager(world);
  let wantChop: ReturnType<typeof trees.at> = null;
  let chopSwing = 0;
  /** minigierka przy ścinaniu trafiona – PD ×3 */
  let chopGreen = false;
  /** kierunek WSAD w tej klatce (pchanie katapulty) */
  let pushDir: [number, number] | null = null;
  let wasSwimming = false, splashT = 0, cullT = 0, skyT = 0;
  // siekiera z plecaka albo założony topór minotaura
  const axeReach = () => toolReach([...invc.inv.bag, invc.inv.eq.weapon], 'axe');
  const hasAxe = () => axeReach() > 0;
  const treeLevel = (t: { kind: string }) => TREE_LEVEL[t.kind] ?? 1;
  // minigierka przy łowieniu i ścinaniu (spacja na zielonym polu – czynność o połowę krótsza)
  const minigame = new Minigame(world.layer);
  /** PD rzemiosła; po przekroczeniu progu – podpowiedź o nauce u trenera */
  function craftExp(id: CraftId, lvl: number, green: boolean) {
    const s = crafting[id], before = canTrain(s);
    const n = gainCraftExp(crafting, id, craftActionExp(lvl, green));
    floaters.add(hero.sx + 18, hero.sy - 60, `+${n} ${CRAFT_NAMES[id]} exp`, green ? '#9af07a' : '#c8e0a0');
    if (!before && canTrain(s)) hud.say(`You can now learn ${CRAFT_NAMES[id]} level ${s.lvl + 1} from ${CRAFT_TRAINER[id]} (${trainFee(s.lvl + 1)} gold).`);
    craftWin.refresh();
  }
  // łowienie ryb: łowiska z world.json, wędka w plecaku, 6 s, szansa ze Szczęścia
  const cryptBats = info.crypt?.tower ? new CryptBats(world.layer, world, info.crypt.tower) : null;
  const fishing = new FishingManager(world.layer, world, (info.fishing ?? []).map((f) => ({ u: f.u, v: f.v, h: f.h ?? info.seaH ?? 44, lvl: f.lvl ?? 1 })));
  // ryby na morzu (skoki, płetwy, grzbiety) – tylko ozdoba
  const seaLife = new SeaLife(world.layer, world, atlas);
  const hasRod = () => toolReach(invc.inv.bag, 'rod') > 0;
  let fishHp = 0;
  /** minigierka przy łowieniu trafiona – szansa złowienia +10% */
  let fishGreen = false;
  let wantFish: { spot: FishSpot; at: [number, number] } | null = null;
  /** miejsce na brzegu, z którego spławik (stała odległość rzutu w kierunku patrzenia) spada w łowisko */
  function fishStand(spot: FishSpot): [number, number] {
    const C = world.size, su = spot.u - world.cx * C, sv = spot.v - world.cy * C;
    hero.faceTo(su, sv);
    const [bx, by] = bobberOffset(hero.dir);
    const [du, dv] = unrotVec((bx + 2 * by) / 2, (2 * by - bx) / 2);          // piksele ekranu → wektor świata
    return [su - du, sv - dv];
  }
  /** kwiaty z donicy: bukiet „Flowers” do plecaka, donica pusta do odrośnięcia (BALANCE.flowerRegrow) */
  function pickFlowers(p: PlanterRef) {
    if (!planters.pick(p)) return;
    const C = world.size;
    hero.faceTo(p.gu - world.cx * C, p.gv - world.cy * C);
    invc.addMaterial('flowers');
    floaters.add(hero.sx, hero.sy - 44, `+1 ${ITEMS.flowers.name}`, '#e8d0a0');
    sfx.play('pickup');
  }
  /** przerwanie łowienia (atak, umiejętność, czar, unik, skok) */
  function stopFishing() {
    wantFish = null;
    if (!fishing.active) return;
    fishing.cancel();
    hud.float('You stop fishing', '#c8bca4');
  }
  /** przerwanie ścinania (atak, umiejętność, unik, skok, ruch) – komunikat tylko, gdy postać rąbała */
  function stopChop() {
    wantChop = null;
    if (up.pull && !up.lifting) { up.cancel(); hud.float('You let go of the tree', '#c8bca4'); }
    if (!trees.chopping) return;
    trees.cancel();
    hud.float('You stop chopping', '#c8bca4');
  }
  function startFishing(spot: FishSpot) {
    if (fishing.active) return;
    if (!hasRod()) { hud.float('You need a fishing rod – buy one at the shop', '#ffb08a'); return; }
    if (hero.swimming) { hud.float("You can't fish while swimming", '#c8bca4'); return; }
    if (crafting.fishing.lvl < spot.lvl) { hud.float(`Requires Fishing level ${spot.lvl}`, '#ffb08a'); return; }
    if (toolReach(invc.inv.bag, 'rod') < spot.lvl) { hud.float(`Your rod is too weak for this spot (level ${spot.lvl})`, '#ffb08a'); return; }
    trees.cancel(); wantChop = null;
    combat!.stand();
    combat!.setTarget(null);
    hero.path = [];
    // podejście nad wodę: spławik ma spaść w łowisko (gdy tam nie da się stanąć – łowi z miejsca)
    const at = fishStand(spot), C = world.size;
    if (!wantFish && Math.hypot(at[0] - hero.u, at[1] - hero.v) > 8 && world.landGlobal(world.cx * C + at[0], world.cy * C + at[1]) && goToWorld(at[0], at[1], false)) {
      wantFish = { spot, at };
      return;
    }
    wantFish = null;
    hero.faceTo(spot.u - world.cx * C, spot.v - world.cy * C);
    fishHp = combat!.hp;
    fishGreen = false;
    fishing.start(spot, () => Math.random() < fishChance(invc.stats.luck, fishGreen));
    minigame.start(crafting.fishing.lvl);
    hud.float('Press SPACE when the marker is on green!', '#c8e0a0');
    sfx.play('swing');
  }
  function goChop(tree: NonNullable<ReturnType<typeof trees.at>>) {
    trees.cancel();
    if (canUproot(char.race)) {
      // półolbrzym nie rąbie – wyrywa z korzeniami (Siła wg poziomu drzewa)
      if (up.busy) return;
      if (upCd > 0) { hud.float(`You need to rest before uprooting another tree (${Math.ceil(upCd)} s)`, '#c8bca4'); return; }
      const need = uprootStr(treeLevel(tree));
      if (invc.stats.attrs.str < need) { hud.float(`You need ${need} Strength to uproot this tree`, '#ffb08a'); return; }
      walkToTree(tree);
      return;
    }
    if (!hasAxe()) { hud.float('You need an axe – buy one at the shop', '#ffb08a'); return; }
    const tl = treeLevel(tree);
    if (crafting.woodcutting.lvl < tl) { hud.float(`Requires Woodcutting level ${tl}`, '#ffb08a'); return; }
    if (axeReach() < tl) { hud.float(`Your axe is too weak for this tree (level ${tl})`, '#ffb08a'); return; }
    walkToTree(tree);
  }
  function walkToTree(tree: NonNullable<ReturnType<typeof trees.at>>) {
    combat!.stand();
    combat!.setTarget(null);
    const C = world.size, tu = tree.gu - world.cx * C, tv = tree.gv - world.cy * C;
    const du = hero.u - tu, dv = hero.v - tv, l = Math.hypot(du, dv) || 1;
    wantChop = tree;
    goToWorld(tu + (du / l) * 20, tv + (dv / l) * 20, true);
  }

  /** cel rzutu drzewem: potwór pod kursorem albo punkt ziemi, przycięty do zasięgu z Siły */
  const throwAim = () => clampThrow(heroG(), groundAim(heroG()), invc.stats.attrs.str);
  function throwTree() {
    const at = throwAim(), str = invc.stats.attrs.str;
    hero.faceTo(at[0] - world.cx * world.size, at[1] - world.cy * world.size);
    sfx.play('swing');
    up.toss((h) => {
      const from = heroG(), time = Math.max(0.35, dist(from, at) / BALANCE.uproot.speed), dmg = throwDamage(str, h.lvl);
      online?.sendStone([...from, ...at, time, `tree:${h.look.join(',')}`.slice(0, 85)]);
      stones.add({ from, to: at, t: 0, time, kind: 'tree', look: h.look }, () => {
        sfx.play('quake');
        if (!sfx.sample('tree_fall', 0.8)) sfx.play('die_skeleton');
        camera.shake(0.35, 3);
        const hitMobs = [...mobs.alive()].filter((m) => inBlast(at, [m.pos[0], m.pos[1]]));
        hitMobs.forEach((m, i) => {
          combat!.hit(m, dmg, { type: 'blunt', quiet: i > 0, sure: true });
          if ((m.state as string) === 'dead') return;
          m.stun = Math.max(m.stun, BALANCE.uproot.stun);
          const [x, y] = world.toScreenGlobal(m.pos[0], m.pos[1]);
          floaters.add(x, y - 66, 'stunned!', '#b0b0ff');
        });
      });
    });
  }
  /** odnowienie wyrywania drzew (s) – od chwili wyrwania */
  let upCd = 0;
  /** kłody z drzewa: losowo BALANCE.logs sztuk */
  function dropLogs(tree: { gu: number; gv: number }, lvl: number) {
    const [a, b] = BALANCE.logs, n = a + Math.floor(lootRng() * (b - a + 1)), id = WOOD[lvl - 1].id;
    loot.spawn([tree.gu, tree.gv], { gold: 0, hpPot: false, mpPot: false, item: null, mats: Array(n).fill(id) });
  }
  function uprootTick(dt: number, t: number) {
    const c = combat!;
    upCd = Math.max(0, upCd - dt);
    if (c.dead || world.inInterior || hero.swimming || hero.boating || hero.flying || c.sitting || siegeSetup || onager.manned || helping || scrollT >= 0 || boat.state === 'unpack') { if (up.busy) { up.cancel(); up.drop(); } }
    const got = up.update(dt, t, up.held ? throwAim() : null);
    if (!got) return;
    upCd = BALANCE.uproot.cooldown;
    if (!sfx.sample('tree_fall', 0.9)) sfx.play('quake');
    camera.shake(0.25, 2);
    if (lootRng() < BALANCE.uproot.wood) dropLogs(got.tree, got.lvl);
    hud.float('LMB throw · F put it down', '#ffe8a0');
  }

  // ---------------------------------------------------------------- kuźnia, port, wrak, górnictwo, łódź
  const structs = new StructureManager(world, world.layer);
  void structs.load();
  const ores = new OreManager(world, world.layer, seeded(4242));
  // quest „The Stone Face”: fioletowe muchomory na cmentarzysku i krzaki z czerwonymi jagodami w lesie
  const forage = new ForageManager(world, atlas, world.layer, seeded(5151));
  function pickForage(r: ForageRef) {
    if (!forage.pick(r)) return;
    const C = world.size, id = r.kind === 'toad' ? 'toadstool' : 'berries';
    combat!.stand();
    hero.path = [];
    hero.faceTo(r.gu - world.cx * C, r.gv - world.cy * C);
    invc.addMaterial(id);
    floaters.add(hero.sx, hero.sy - 44, `+1 ${ITEMS[id].name}`, r.kind === 'toad' ? '#c89aff' : '#ff8a8a');
    sfx.play('pickup');
  }
  void ores.load();
  const boat = new Boat(hero);
  boat.heroName = char.name;
  void boat.load();
  const pickReach = () => toolReach(invc.inv.bag, 'pick');
  let wantMine: OreRef | null = null;
  let mineGreen = false;
  let mineSwing = 0;
  /** wytapianie w palenisku: pozostały czas (s) */
  let smeltT = 0;
  /** rozkładanie łodzi: HP na starcie (cios przerywa) */
  let unpackHp = 0;
  let boatHp = 0;
  let boatPrev: Boat['state'] = 'none';
  const addMats = (id: MaterialId, n: number) => { for (let i = 0; i < n; i++) invc.inv.mats[id] = (invc.inv.mats[id] ?? 0) + 1; invc.onChange(false); };
  const matName = (id: string) => ITEMS[id]?.name ?? id;

  function stopMine(msg = true) {
    wantMine = null;
    if (!ores.mining) return;
    ores.cancel();
    if (msg) hud.float('You stop mining', '#c8bca4');
  }
  function goMine(o: OreRef) {
    stopMine(false);
    if (pickReach() <= 0) { hud.float('You need a pickaxe – buy one at the shop', '#ffb08a'); return; }
    combat!.stand();
    combat!.setTarget(null);
    trees.cancel(); wantChop = null;
    const C = world.size, tu = o.gu - world.cx * C, tv = o.gv - world.cy * C;
    const du = hero.u - tu, dv = hero.v - tv, l = Math.hypot(du, dv) || 1;
    wantMine = o;
    goToWorld(tu + (du / l) * 22, tv + (dv / l) * 22, true);
  }
  /** palenisko: 4 rudy → 1 sztaba; gracz wybiera, ile sztab wytopić (okienko ilości), wytop trwa BALANCE.mining.smeltTime s */
  let smeltN = 0;
  function smelt(want?: number) {
    const ore = invc.inv.mats.iron_ore ?? 0;
    const [bars] = smeltable(ore);
    if (bars <= 0) { hud.float(`You need ${BALANCE.mining.orePerBar} Iron Ore to smelt a bar`, '#ffb08a'); return; }
    if (smeltT > 0) return;
    if (want == null) {
      const per = BALANCE.mining.orePerBar;
      qtyDlg.show({
        title: 'Smelt how many Iron Bars?', info: `${per} ${matName('iron_ore')} → 1 ${matName('iron_bar')} · you have ${ore} ore`,
        max: bars, n: bars, sum: (n) => `uses ${n * per} ${matName('iron_ore')}`, ok: (n) => smelt(n),
      });
      return;
    }
    smeltN = Math.max(1, Math.min(bars, want));
    combat!.stand(); hero.path = [];
    smeltT = BALANCE.mining.smeltTime;
    hud.float('Smelting iron ore…', '#ffc890');
    sfx.play('swing');
  }
  function finishSmelt() {
    const ore = invc.inv.mats.iron_ore ?? 0;
    const [bars, used] = smeltable(ore, smeltN || Infinity);
    if (bars <= 0) return;
    invc.inv.mats.iron_ore = ore - used;
    addMats('iron_bar', bars);
    floaters.add(hero.sx, hero.sy - 80, `+${bars} ${matName('iron_bar')}`, '#e0e4f0');
    craftExp('smithing', 1, false);
    sfx.play('coin');
    hud.say(`You smelt ${used} Iron Ore into ${bars} Iron Bar${bars > 1 ? 's' : ''}. Forge them at the anvil.`);
  }
  // kowadło (kowalstwo) i stocznia (szkutnictwo) – okna minigier
  const hudHost = document.querySelector<HTMLElement>('#hud')!;
  const qtyDlg = new QtyDialog(hudHost);
  const confirmDlg = new ConfirmDialog(hudHost);
  const smithWin = new SmithingWindow(document.body, {
    bars: () => invc.inv.mats.iron_bar ?? 0,
    level: () => crafting.smithing.lvl,
    finish: (r, grade, score) => {
      invc.inv.mats.iron_bar = Math.max(0, (invc.inv.mats.iron_bar ?? 0) - r.bars);
      const n = r.qty(grade);
      addMats(r.out as MaterialId, n);
      craftExp('smithing', r.lvl, grade === 'masterwork' || grade === 'fine');
      savePos();
      return `+${n} ${matName(r.out)} (accuracy ${score}%)`;
    },
    sound: (k) => sfx.play(k === 'perfect' ? 'coin' : k === 'miss' ? 'click' : k === 'done' ? 'levelup' : 'hit'),
  });
  const shipWin = new ShipyardWindow(document.body, {
    have: () => ({ gold: invc.gold, mats: invc.inv.mats as Record<string, number>, lvl: crafting.shipbuilding.lvl }),
    nameOf: matName,
    pay: (r) => { const w = { gold: invc.gold, mats: invc.inv.mats as Record<string, number> }; payFor(r, w); invc.gold = w.gold; invc.onChange(false); savePos(); },
    finish: (r, cls, score) => {
      const id = r.out(cls);
      if (!invc.addItem(id)) loot.spawn(heroG(), { gold: 0, hpPot: false, mpPot: false, item: id });
      const n = buildExp(r, cls);
      const before = canTrain(crafting.shipbuilding);
      gainCraftExp(crafting, 'shipbuilding', n);
      if (!before && canTrain(crafting.shipbuilding)) hud.say(`You can now learn Shipbuilding level ${crafting.shipbuilding.lvl + 1} from ${CRAFT_TRAINER.shipbuilding}.`);
      craftWin.refresh();
      savePos();
      hud.say(`You built a ${BOAT_CLASSES[cls].name} ${r.name} (score ${score}%). Click it in your backpack next to water to launch it.`);
      return `${ITEMS[id]?.name ?? id} added to your backpack · +${n} Shipbuilding exp`;
    },
    sound: (k) => sfx.play(k === 'miss' ? 'click' : k === 'done' ? 'levelup' : k === 'stage' ? 'pickup' : 'hit'),
  });
  const siegeWin = new WorkshopWindow(document.body, {
    have: () => ({ gold: invc.gold, mats: invc.inv.mats as Record<string, number>, lvl: crafting.siegecraft.lvl }),
    nameOf: matName,
    pay: (r) => { const w = { gold: invc.gold, mats: invc.inv.mats as Record<string, number> }; payFor(r, w); invc.gold = w.gold; invc.onChange(false); savePos(); },
    finish: (r, cls, score) => {
      const id = r.out(cls);
      if (!invc.addItem(id)) loot.spawn(heroG(), { gold: 0, hpPot: false, mpPot: false, item: id });
      const n = siegeExp(r, cls), before = canTrain(crafting.siegecraft);
      gainCraftExp(crafting, 'siegecraft', n);
      if (!before && canTrain(crafting.siegecraft)) hud.say(`You can now learn Siegecraft level ${crafting.siegecraft.lvl + 1} from ${CRAFT_TRAINER.siegecraft}.`);
      craftWin.refresh();
      savePos();
      hud.say(`You built a ${SIEGE_CLASSES[cls].name} ${r.name} (score ${score}%).`);
      return `${ITEMS[id]?.name ?? id} added to your backpack · +${n} Siegecraft exp`;
    },
    sound: (k) => sfx.play(k === 'miss' ? 'click' : k === 'done' ? 'levelup' : k === 'stage' ? 'pickup' : k === 'shot' ? 'bow' : 'hit'),
  });
  const knivesWin = new KnivesWindow(document.body, {
    playerName: char.name,
    level: () => combat?.progress.level ?? 1,
    dex: () => invc.stats.attrs.dex,
    gold: () => invc.gold,
    pay: (n) => { if (invc.gold < n) return false; invc.gold -= n; invc.onChange(false); savePos(); return true; },
    win: (n) => { invc.gold += n; invc.onChange(false); },
    result: (won) => { tavernStats.games++; if (won) tavernStats.wins++; else tavernStats.losses++; savePos(); },
    hand: () => (char.race === 'minotaur' ? 'brown' : 'light'),
    siege: () => siege.challenge(),
    sound: (k) => sfx.play(k === 'throw' ? 'bow' : k === 'hit' ? 'hit' : k === 'miss' ? 'click' : k === 'win' ? 'levelup' : k === 'lose' ? 'click' : 'coin'),
  });
  void hudHost;

  /** najbliższy punkt wody (globalnie) w promieniu r od bohatera – albo null */
  function waterNear(r: number): [number, number] | null {
    const h = heroG();
    if (world.swimGlobal(h[0], h[1])) return h;
    let best: [number, number] | null = null, bd = Infinity;
    for (let du = -r; du <= r; du += 4) for (let dv = -r; dv <= r; dv += 4) {
      const d = Math.hypot(du, dv);
      if (d < bd && d <= r && world.swimGlobal(h[0] + du, h[1] + dv) && world.swimGlobal(h[0] + du * 1.4, h[1] + dv * 1.4)) { bd = d; best = [h[0] + du, h[1] + dv]; }
    }
    return best;
  }
  function landNear(r: number): [number, number] | null {
    const h = heroG();
    let best: [number, number] | null = null, bd = Infinity;
    for (let du = -r; du <= r; du += 4) for (let dv = -r; dv <= r; dv += 4) {
      const d = Math.hypot(du, dv);
      if (d < bd && d <= r && world.landGlobal(h[0] + du, h[1] + dv)) { bd = d; best = [h[0] + du, h[1] + dv]; }
    }
    return best;
  }
  /** klik w zwój łodzi w plecaku: rozwinięcie zwoju przy wodzie albo zwinięcie łodzi */
  function boatClick(id: string) {
    if (landFirst()) return;
    if (boat.state === 'on') {
      const land = landNear(60), C = world.size;
      boat.pack();
      if (land) { hero.u = land[0] - world.cx * C; hero.v = land[1] - world.cy * C; hero.path = []; }
      hud.float(land ? 'You pack the boat and step ashore' : 'You pack the boat – into the water!', '#c8e0ff');
      sfx.play('pickup');
      return;
    }
    if (boat.state === 'moored') {
      const h = heroG();
      if (Math.hypot(boat.g[0] - h[0], boat.g[1] - h[1]) > 120) { hud.float('Your boat is too far away to pack it', '#ffb08a'); return; }
      boat.pack();
      hud.float('You pack the boat back into the scroll', '#c8e0ff');
      sfx.play('pickup');
      return;
    }
    if (boat.state === 'unpack') { boat.cancelUnpack(); hud.float('You stop unrolling the scroll', '#c8bca4'); return; }
    if (boat.busy) return;
    if (ball) { hud.float('Pack your balloon first', '#ffb08a'); return; }          // naraz tylko jedno: balon albo łódź
    if (!boat.ready) { hud.float('The boat is not available', '#ffb08a'); return; }
    if (world.inInterior) { hud.float('You need open water to launch a boat', '#ffb08a'); return; }
    const w = waterNear(70);
    if (!w) { hud.float('Go to the shore or into the water to launch the boat', '#ffb08a'); return; }
    // łódź trochę dalej od brzegu niż pierwsza komórka wody (żeby nie stała na piasku)
    const h = heroG(), l = Math.hypot(w[0] - h[0], w[1] - h[1]);
    let at: [number, number] = w;
    // bohater w wodzie – łódź obok niego, nie pod nim
    if (l === 0) for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, p: [number, number] = [h[0] + Math.cos(a) * 32, h[1] + Math.sin(a) * 32];
      if (world.swimGlobal(p[0], p[1])) { at = p; break; }
    }
    // najpierw miejsce z wolną wodą wokół kadłuba (BOAT_HULL), potem byle woda
    const clear = (p: [number, number]) => {
      for (let k = 0; k < 8; k++) if (!world.swimGlobal(p[0] + Math.cos(k * Math.PI / 4) * BOAT_HULL, p[1] + Math.sin(k * Math.PI / 4) * BOAT_HULL)) return false;
      return world.swimGlobal(p[0], p[1]);
    };
    if (l > 0) {
      let best: [number, number] | null = null;
      for (const ext of [28, 36, 44, 20, 12]) {
        const p: [number, number] = [w[0] + ((w[0] - h[0]) / l) * ext, w[1] + ((w[1] - h[1]) / l) * ext];
        if (clear(p)) { best = p; break; }
        if (!best && world.swimGlobal(p[0], p[1])) best = p;
      }
      if (best) at = best;
    }
    stopFishing(); stopChop(); stopMine(false);
    combat!.stand(); hero.path = [];
    hud.showInventory(false);                                         // ekwipunek się zamyka – widać rozwijanie zwoju
    hero.faceTo(at[0] - world.cx * world.size, at[1] - world.cy * world.size);
    boat.startUnpack(id, at);
    unpackHp = combat!.hp;
      }
  // ---------------------------------------------------------------- zwój powrotu do miasta
  const TOWNS: Town[] = info.cells.filter((c) => c.biome === 'town' && !c.group).map((c) => ({ name: c.name, g: [(c.cx + 0.5) * world.size, (c.cy + 0.5) * world.size], at: start }));
  /** rozwijanie zwoju powrotu: czas (s; −1 – nie) i zdrowie w poprzedniej klatce (cios przerywa) */
  let scrollT = -1, scrollHp = 0;
  type ScrollId = 'town_scroll' | 'tornemia_scroll';
  let scrollId: ScrollId = 'town_scroll';
  function stopScroll(msg = true) {
    if (scrollT < 0) return;
    scrollT = -1;
    if (msg) hud.float('You stop reading the scroll', '#c8bca4');
  }
  function readTownScroll(id: ScrollId = 'town_scroll') {
    if (id === 'tornemia_scroll' && !info.tornemia) return;
    if (busy || combat!.dead || landFirst()) return;
    if (scrollT >= 0) { stopScroll(); return; }
    if (boat.state === 'unpack') { hud.float('Your hands are full', '#c8bca4'); return; }
    stopFishing(); stopChop(); stopMine(false);
    combat!.cancelCast();
    combat!.stand(); combat!.setTarget(null);
    hero.path = [];
    hud.showInventory(false);                                         // widać rozwijanie zwoju
    scrollT = 0;
    scrollId = id;
    scrollHp = combat!.hp;
    sfx.play('pickup');
  }
  // ---------------------------------------------------------------- Flying Powder
  /** chwila ostatniego użycia proszku (ms) */
  let powderAt = -1e9;
  /** od razu, bez ekranu wczytywania: losowe miejsce tej samej komórki świata albo poziomu podziemi */
  function usePowder(): boolean {
    if (busy || combat!.dead || !((invc.inv.mats.flying_powder ?? 0) > 0) || landFirst()) return false;
    if (world.indoors) { hud.float('Not under a roof', '#c8bca4'); return false; }
    if (boat.state === 'unpack') { hud.float('Your hands are full', '#c8bca4'); return false; }
    const now = performance.now(), P = BALANCE.flyingPowder;
    if (now - powderAt < P.cooldown * 1000) { hud.float('The dust has not settled yet', '#c8bca4'); return false; }
    const g = world.grid, C = world.size, [si, sj] = g.cellOf(hero.u, hero.v);
    const inCell = (i: number, j: number) => { const [u, v] = g.cellCenter(i, j); return u > 8 && v > 8 && u < C - 8 && v < C - 8; };
    const dry = (i: number, j: number) => { const [u, v] = g.cellCenter(i, j); return inCell(i, j) && world.landAt(g, u, v); };
    const o = { size: world.meta.NC, minDist: P.minDist / world.meta.CELL };
    const start = nearestWalkable(g.cellH, si, sj);
    const to = start && (powderSpot(g.cellH, start[0], start[1], Math.random, { ...o, ok: dry }) ?? powderSpot(g.cellH, start[0], start[1], Math.random, { ...o, ok: inCell }));
    if (!to) { hud.float('The wind does not answer here', '#c8bca4'); return false; }
    powderAt = now;
    stopFishing(); stopChop(); stopMine(false); stopScroll(false);
    const c = combat!;
    c.cancelCast(); c.stand(); c.setTarget(null); c.clearShots();
    invc.inv.mats.flying_powder--;
    invc.onChange(false);
    if (boat.state === 'on') boat.pack();                             // łódź wraca zwinięta do plecaka
    hud.showInventory(false);
    effects.ring(0x9ad0ff);
    online?.sendPowder();                                             // przed nową pozą – serwer przyjmie skok
    leaveSiege();
    hero.teleport(g.cellCenter(to[0], to[1]));
    effects.clearMark();
    for (const d of doors) d.enter.armed = d.exit.armed = false;      // lądowanie przy drzwiach nie wprowadza do środka
    snapCamera();
    effects.ring(0x9ad0ff);
    if (!sfx.sample('teleport_blink', 1, 0, true)) sfx.play('dash');
    savePos();
    hud.say('The powder flares up and the wind drops you somewhere else.');
    return true;
  }
  function scrollTick(dt: number, t: number) {
    const c = combat!;
    if (scrollT >= 0 && (c.dead || c.hp < scrollHp)) stopScroll(!c.dead);
    if (scrollT < 0) return;
    scrollHp = c.hp;
    scrollT += dt;
    const T = BALANCE.townScroll.time;
    showUnroll(Math.min(1, scrollT / T), T - scrollT, scrollId === 'tornemia_scroll' ? 'Travelling to Tornemia' : 'Returning to town', t);
    if (scrollT < T || busy) return;
    scrollT = -1;
    if (!((invc.inv.mats[scrollId] ?? 0) > 0)) return;
    if (scrollId === 'tornemia_scroll') {
      toTown((name) => `The scroll crumbles to dust. Welcome to <span style="color:#ffde78">${name}</span>, the capital of Glastemia.`, () => { invc.inv.mats.tornemia_scroll--; invc.onChange(false); }, { name: 'Tornemia', g: info.tornemia!.center, at: info.tornemia!.start });
      return;
    }
    toTown((name) => `The scroll crumbles to dust. You are back in <span style="color:#ffde78">${name}</span>.`, () => { invc.inv.mats.town_scroll--; invc.onChange(false); });
  }
  /** przeniesienie do najbliższego miasta (Zwój powrotu, czar Portal, Loftus; z Tornemii – do Stilden) albo do podanego (Zwój Tornemii);
   *  pay – koszt, gdy miasto jest */
  function toTown(msg: (town: string) => string, pay?: () => void, to?: Town) {
    const cd = world.inInterior ? curDoor() : null, o = cd ? outPos(cd) : null;
    const town = to ?? nearestTown(TOWNS, o ? [o.cx * world.size + o.u, o.cy * world.size + o.v] : heroG());
    if (!town) return;
    pay?.();
    if (boat.state === 'on') boat.pack();                             // łódź wraca zwinięta do plecaka
    effects.ring(0x9ad0ff);
    if (!sfx.sample('teleport_blink', 1, 0, true)) sfx.play('dash');
    void jump(town.at.cx, town.at.cy, [town.at.u, town.at.v]).then(() => {
      effects.ring(0x9ad0ff);
      savePos();
      hud.say(msg(town.name));
    });
  }
  /** rozwijany zwój w rękach bohatera (pixel art kodem) i fioletowe kółko postępu wsiadania / wysiadania (F) */
  const scrollFx = new Graphics();
  // nad głową w czasie rozwijania: ikona zwoju, odliczanie 10 → 0 i napis „Unpacking the boat”
  const unpackUi = new Container();
  const unpackIcon = new Graphics();
  const unpackNum = nameLabel('10', 0xffe8a0), unpackTxt = nameLabel('Unpacking the boat', 0xc8e0ff);
  unpackNum.visible = unpackTxt.visible = true;
  unpackNum.style.fontSize = 12; unpackNum.style.fontWeight = '600';
  unpackNum.anchor.set(0, 0.5); unpackTxt.anchor.set(0.5, 1);
  unpackUi.addChild(unpackIcon, unpackNum, unpackTxt);
  unpackUi.zIndex = 1e7;
  {
    // ikona 12×10: zwinięty pergamin z wałkiem i czerwoną pieczęcią
    const g = unpackIcon;
    g.rect(-9, -5, 12, 9).fill(0x1a1210);
    g.rect(-8, -4, 10, 7).fill(0xe8d6a4).rect(-8, -4, 10, 1).fill(0xf6ead0).rect(-8, 2, 10, 1).fill(0xb89a62);
    g.rect(-6, -2, 6, 1).fill(0x6a4a8a).rect(-6, 0, 4, 1).fill(0x7a5a3a);
    g.rect(1, -6, 3, 11).fill(0x1a1210).rect(2, -5, 1, 9).fill(0x8a5a34);
    g.rect(-3, 2, 3, 3).fill(0x1a1210).rect(-2, 3, 1, 1).fill(0xc03a2a);
  }
  unpackIcon.x = -5; unpackNum.position.set(2, -1);
  unpackTxt.position.set(0, -8);
  const holdRing = new Graphics();
  holdRing.zIndex = 1e7;
  /** przytrzymanie F przy łodzi: tryb i czas */
  let boardHold: { mode: 'board' | 'leave'; t: number } | null = null;
  let fHeld = false;
  addEventListener('keydown', (e) => { if (e.code === 'KeyF') fHeld = true; });
  addEventListener('keyup', (e) => { if (e.code === 'KeyF') fHeld = false; });
  addEventListener('blur', () => { fHeld = false; });
  function startBoardHold(mode: 'board' | 'leave') {
    if (boardHold?.mode === mode) return;
    if (mode === 'board') {
      const c = boat.boardCheck();                                   // właściciel, drużyna, miejsca (src/logic/boarding.ts)
      if (!c.ok) { hud.float(c.reason, '#ffb08a'); return; }
    }
    stopFishing(); stopChop(); stopMine(false);
    combat!.stand(); hero.path = [];
    boardHold = { mode, t: 0 };
  }
  function drawScroll(p: number, t: number) {
    // dwa drewniane wałki, między nimi pergamin rozwijany na boki; runy pojawiają się z rozwijaniem, iskry na końcu
    const w = Math.round(4 + 26 * p), x0 = -Math.floor(w / 2), y0 = -40;
    const g = scrollFx.clear();
    g.rect(x0, y0, w, 11).fill(0xe8d6a4).rect(x0, y0, w, 1).fill(0xf6ead0).rect(x0, y0 + 10, w, 1).fill(0xb89a62);
    for (let i = 0; i < Math.floor((w - 4) / 4); i++) g.rect(x0 + 2 + i * 4, y0 + 3 + (i % 2), 2, 1).fill(0x6a4a8a).rect(x0 + 2 + i * 4, y0 + 7 - (i % 2), 3, 1).fill(0x7a5a3a);
    for (const x of [x0 - 2, x0 + w]) g.rect(x, y0 - 2, 2, 15).fill(0x5a3624).rect(x, y0 - 2, 1, 15).fill(0x8a5a34).rect(x, y0 - 3, 2, 1).fill(0xc8a050).rect(x, y0 + 13, 2, 1).fill(0xc8a050);
    if (p > 0.5) for (let i = 0; i < 4; i++) {
      const a = t * 3 + i * 1.6, rr = 6 + 10 * p;
      g.rect(Math.round(Math.cos(a) * rr), Math.round(y0 + 5 + Math.sin(a) * rr * 0.5), 1, 1).fill(i % 2 ? 0xb88aff : 0x9ad0ff);
    }
  }
  /** zwój w rękach i odliczanie nad głową: postęp 0–1, ile sekund zostało, napis */
  function showUnroll(p: number, left: number, label: string, t: number) {
    if (scrollFx.parent !== hero.view) hero.view.addChild(scrollFx);
    drawScroll(p, t);
    if (unpackUi.parent !== world.layer) world.layer.addChild(unpackUi);
    unpackUi.position.set(Math.round(hero.sx), Math.round(hero.sy - 104));
    const n = String(Math.max(0, Math.ceil(left)));
    if (unpackNum.text !== n) unpackNum.text = n;
    if (unpackTxt.text !== label) unpackTxt.text = label;
  }
  function drawRing(p: number) {
    // pierścień pixel art: 16 segmentów, wypełnianych zgodnie z zegarem od góry
    const g = holdRing.clear(), N = 16, R = 7;
    for (let i = 0; i < N; i++) {
      const a = -Math.PI / 2 + (i / N) * Math.PI * 2, x = Math.round(Math.cos(a) * R), y = Math.round(Math.sin(a) * R);
      g.rect(x - 1, y - 1, 3, 3).fill(0x1a1210).rect(x, y, 1, 1).fill(i < Math.floor(p * N) ? 0xa86af0 : 0x3a2a4a);
    }
    if (p > 0) g.rect(-1, -1, 3, 3).fill(0xc8a0ff);
  }
  /** wrak: skrzynia w ładowni (raz na postać) */
  const ghostState = { chest: !!(char.quests as { ghost?: { chest?: boolean } } | undefined)?.ghost?.chest, map: !!(char.quests as { ghost?: { map?: boolean } } | undefined)?.ghost?.map };
  const GHOST_WEAPON: Record<string, string> = { warrior: 'sword3', hunter: 'bow3', wizard: 'staff3', healer: 'mace3', darkknight: 'sword3' };
  function openGhostChest() {
    if (ghostState.chest) { hud.float('The chest is empty', '#c8bca4'); return; }
    const weapon = char.race === 'minotaur' && (char.cls === 'warrior' || char.cls === 'paladin') ? 'maxe3' : GHOST_WEAPON[char.cls] ?? CLASS_WEAPON[char.cls].replace(/1$/, '3');
    const items = ['spyglass', weapon, 'sea_map'];
    const free = invc.inv.bag.filter((x) => !x).length;
    if (free < items.length) { hud.float(`You need ${items.length} free backpack slots`, '#ffb08a'); return; }
    ghostState.chest = true;
    for (const id of items) invc.addItem(id);
    invc.gold += 1000;
    invc.onChange(false);
    sfx.play('coin');
    floaters.add(hero.sx, hero.sy - 90, '+1000 gold', '#ffd048', true);
    hud.say(`In the captain's chest: a Spyglass, 1000 gold, ${ITEMS[weapon]?.name ?? weapon} and an old map you cannot read. Maybe Mitrandus can make sense of it.`);
    savePos();
  }
  /** skrzynie w podziemiach: raz na postać; im głębiej, tym więcej złota i lepszy przedmiot */
  const openedChests = new Set((char.quests as { chests?: string[] } | undefined)?.chests ?? []);
  function openDungeonChest(c: DungeonInfo['chests'][number], level: number) {
    if (openedChests.has(c.id)) { hud.float('The chest is empty', '#c8bca4'); return; }
    if (!invc.inv.bag.some((x) => !x)) { hud.float('You need a free backpack slot', '#ffb08a'); return; }
    const l = rollChest(level, Math.random);
    openedChests.add(c.id);
    world.setAnim(c.anim, 1);
    invc.addItem(l.item);
    for (let i = 0; i < l.potions; i++) { invc.addPotion('hp'); invc.addPotion('mp'); }
    invc.gold += l.gold;
    invc.onChange(false);
    sfx.play('coin');
    floaters.add(hero.sx, hero.sy - 90, `+${l.gold} gold`, '#ffd048', true);
    hud.say(`In the chest: ${l.gold} gold, ${l.potions} Health and ${l.potions} Mana Potions, ${ITEMS[l.item].name}.`);
    savePos();
  }
  function readSeaMap(person: NonNullable<ReturnType<typeof folk.at>>) {
    const line = 'Hmm… this is no ordinary map. The rest of this story is still being written – support us on Patreon to speed it up :)';
    ghostState.map = true;
    floaters.say(() => [person.c.x, person.c.y - person.tall], person.def.name, line);
    hud.say(`${line} <a href="https://www.patreon.com/cw/glastemia" target="_blank" rel="noopener" style="color:#ffde78">patreon.com/cw/glastemia</a>`, person.def.name);
    savePos();
  }
  // ---------------------------------------------------------------- katapulta w polu
  const onager = new Siege(world);
  /** zużycie maszyn z plecaka wg klasy (0 – nowa); zapisywane z postacią */
  const siegeWear: Record<string, number> = {};
  for (const [k, v] of Object.entries((char.quests as { siege?: Record<string, unknown> } | undefined)?.siege ?? {})) if (isCatapult(k) && typeof v === 'number' && v > 0 && v < 1) siegeWear[k] = v;
  let siegeSetup: { id: string; t: number; hp: number; g: Vec; a: number } | null = null;
  let siegeHp = 0;
  const insideTown = (u: number, v: number) => { const C = world.size, m = BALANCE.townMargin; return u > C + m && v > C + m && u < 2 * C - m && v < 2 * C - m; };
  const siegeGround = (u: number, v: number) => (world.landGlobal(u, v) && !insideTown(u, v) ? world.heightGlobal(u, v) : null);
  /** pomoc przy katapulcie innego gracza: jego id */
  let helping: string | null = null;
  const atMachine = () => onager.manned || helping !== null || !!hero.flying;
  const helperOf = () => (helping ? others?.list.find((o) => o.info.id === helping) : undefined);
  function helpTick() {
    const o = helperOf(), sg = o && others!.pose(o)?.sg;
    if (!sg || combat!.dead || world.inInterior) { helping = null; return false; }
    const c = { g: [sg[0], sg[1]] as Vec, a: sg[2] }, at = crewSpot(c, 1);
    hero.u = at[0] - world.cx * world.size; hero.v = at[1] - world.cy * world.size;
    hero.upper = false;
    hero.crewing = { dir: [Math.cos(c.a), Math.sin(c.a)], speed: o.moving ? HERO_SPEED * pushSpeed(2) : 0 };
    return true;
  }
  function cancelSetup(msg = true) { if (!siegeSetup) return; const id = siegeSetup.id; siegeSetup = null; if (msg) hud.float(isBalloon(id) ? 'You stop inflating the balloon' : 'You stop setting up the catapult', '#c8bca4'); }
  function leaveSiege() {
    if (!onager.manned) return;
    onager.manned = false;
    hero.crewing = null;
  }
  function packSiege() {
    if (onager.cat) siegeWear[onager.cat.item] = wearOf(onager.cat);
    leaveSiege();
    onager.pack();
  }
  function catapultClick(id: string) {
    if (landFirst()) return;
    if (onager.cat) {
      const h = heroG(), c = onager.cat;
      if (Math.hypot(c.g[0] - h[0], c.g[1] - h[1]) > 160) { hud.float('Your catapult is too far away to pack it', '#ffb08a'); return; }
      packSiege();
      invc.onChange(false);
      sfx.play('pickup');
      hud.float('You take the catapult apart and pack it', '#c8e0ff');
      return;
    }
    if (siegeSetup) { cancelSetup(); return; }
    if (busy || combat!.dead) return;
    if (boat.busy || hero.swimming) { hud.float('You need dry ground for a catapult', '#ffb08a'); return; }
    const h = heroG();
    if (world.inInterior || !world.landGlobal(...h)) { hud.float('You need open ground for a catapult', '#ffb08a'); return; }
    if (insideTown(...h)) { hud.float('No siege machines inside the town walls', '#ffb08a'); return; }
    // miejsce przed bohaterem: najpierw tam, gdzie patrzy, potem dookoła
    const a0 = Math.atan2(hero.faceVec[1], hero.faceVec[0]), K = BALANCE.catapult;
    for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = a0 + (k * Math.PI) / 4, g: Vec = [h[0] + Math.cos(a) * K.rear, h[1] + Math.sin(a) * K.rear];
      if (!fits(g, a, siegeGround)) continue;
      stopFishing(); stopChop(); stopMine(false); stopScroll(false);
      combat!.stand(); combat!.cancelCast(); hero.path = [];
      hud.showInventory(false);
      void loadSiege();
      siegeSetup = { id, t: 0, hp: combat!.hp, g, a };
      return;
    }
    hud.float('Not enough level ground here', '#ffb08a');
  }
  // ---------------------------------------------------------------- balon bojowy
  let ball: Balloon | null = null;
  const ballView = new BalloonView(world);
  /** ostatnie miejsce na ziemi, na którym da się stanąć (zapis w locie, śmierć w powietrzu) */
  let ballSafe: Vec = [0, 0];
  let ballSay = 0;
  const landFirst = () => { if (!hero.flying) return false; hud.float('Land the balloon first (F)', '#ffb08a'); return true; };
  function balloonClick(id: string) {
    if (landFirst()) return;
    if (ball) {
      if (dist(ball.g, heroG()) > 160) { hud.float('Your balloon is too far away to pack it', '#ffb08a'); return; }
      ballRest.bomb = nowS() + ball.bombCd;
      ball = null;
      sfx.play('pickup');
      hud.float('You let the air out and fold the balloon', '#c8e0ff');
      return;
    }
    if (siegeSetup) { cancelSetup(); return; }
    if (busy || combat!.dead) return;
    if (boat.busy) { hud.float('Pack your boat first', '#ffb08a'); return; }
    if (hero.swimming) { hud.float('You need dry ground for a balloon', '#ffb08a'); return; }
    if (nowS() < ballRest.patch) { hud.float(`You are still patching the balloon (${Math.ceil(ballRest.patch - nowS())} s)`, '#ffb08a'); return; }
    const h = heroG();
    if (world.inInterior || world.inDungeon) { hud.float('You need the open sky for a balloon', '#ffb08a'); return; }
    if (insideTown(...h)) { hud.float('No siege machines inside the town walls', '#ffb08a'); return; }
    const a0 = Math.atan2(hero.faceVec[1], hero.faceVec[0]), K = BALANCE.balloon;
    for (const r of [K.base + 16, K.base + 40]) for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = a0 + (k * Math.PI) / 4, g: Vec = [h[0] + Math.cos(a) * r, h[1] + Math.sin(a) * r];
      if (!canLand(g, siegeGround)) continue;
      stopFishing(); stopChop(); stopMine(false); stopScroll(false);
      combat!.stand(); combat!.cancelCast(); hero.path = [];
      hud.showInventory(false);
      void loadBalloon();
      siegeSetup = { id, t: 0, hp: combat!.hp, g, a };
      return;
    }
    hud.float('Not enough level ground here', '#ffb08a');
  }
  /** dokąd wolno lecieć: istniejące komórki świata, bez ściany mgły na morzu */
  function skyOk(u: number, v: number): boolean {
    const C = world.size, gu = world.cx * C + u, gv = world.cy * C + v, M = 24;
    const cell = (a: number, b: number) => world.joined(Math.floor(a / C), Math.floor(b / C));
    const fogged = world.isolated ? gv < (info.fogBank?.cy ?? 0) * C + 150 : info.seaEnd != null && gv > info.seaEnd - 150;
    if (cell(gu - M, gv) && cell(gu + M, gv) && cell(gu, gv - M) && cell(gu, gv + M) && !fogged) return true;
    if (ballSay <= 0) { ballSay = 3; hud.float('The wind turns you back', '#c8e0ff'); }
    return false;
  }
  function flyBalloon() {
    if (!ball || ball.state !== 'ground' || hero.boating || hero.swimming || atMachine()) return;
    stopFishing(); stopChop(); stopMine(false); stopScroll(false);
    combat!.stand(); combat!.cancelCast(); combat!.setTarget(null);
    ballSafe = heroG();
    hero.path = [];
    hero.teleport([ball.g[0] - world.cx * world.size, ball.g[1] - world.cy * world.size]);
    takeOff(ball);
    hero.flying = { lift: basketLift(hero.dir, 8), speed: 0, can: skyOk };
    sfx.play('fire');
    hud.float('WSAD fly · LMB drop a bomb · F land', '#ffe8a0');
  }
  function landBalloon() {
    if (!ball || ball.state !== 'fly') return;
    if (insideTown(...heroG())) { hud.float('You cannot land inside the town walls', '#ffb08a'); return; }
    if (!canLand(heroG(), siegeGround)) { hud.float('No level ground to land on here', '#ffb08a'); return; }
    startLanding(ball);
  }
  function dropBomb(first: boolean) {
    const b = ball!, K = BALANCE.balloon.bomb;
    if (b.state !== 'fly') return;
    if (b.bombCd > 0) { if (first) hud.float(`Next bomb in ${Math.ceil(b.bombCd)} s`, '#c8bca4'); return; }
    if (insideTown(...heroG())) { if (first) hud.float('Not over the town!', '#ffb08a'); return; }
    b.bombCd = K.every;
    const at = heroG(), lvl = combat!.progress.level;
    online?.sendStone([...at, ...at, K.fall, 'bomb']);
    sfx.play('swing');
    stones.add({ from: at, to: at, t: 0, time: K.fall, kind: 'bomb' }, () => {
      sfx.play('quake');
      camera.shake(0.3, 3);
      [...mobs.alive()].forEach((m, i) => { const n = bombDamage(lvl, dist(m.pos, at)); if (n > 0) combat!.hit(m, n, { type: 'fire', quiet: i > 0, sure: true }); });
    });
  }
  /** wyjście z kosza; safe – na ostatnie pewne miejsce (śmierć w powietrzu, przeniesienie) */
  function leaveBalloon(safe: boolean) {
    if (!hero.flying) return;
    hero.flying = null;
    const to = safe ? ballSafe : besideBasket(ball?.g ?? heroG(), siegeGround);
    hero.teleport([to[0] - world.cx * world.size, to[1] - world.cy * world.size]);
    if (safe) { if (ball) ballRest.bomb = nowS() + ball.bombCd; ball = null; }
  }
  /** pociski wrogów trafiają w powłokę; zestrzelony balon opada na ostatnie pewne miejsce i trzeba go połatać */
  function balloonHit(dmg: number): boolean {
    if (!hero.flying || !ball) return false;
    sfx.sample('miecz_cios', 0.5);
    floaters.add(hero.sx, hero.sy - seatLift() - 150, `-${Math.round(dmg)}`, '#ffb84a', true);
    if (!hitBalloon(ball, dmg)) return true;
    ballRest.patch = nowS() + BALANCE.balloon.patch;
    leaveBalloon(true);
    camera.shake(0.4, 4);
    sfx.play('quake');
    combat!.takeDamage(Math.max(1, Math.min(combat!.hp - 1, Math.round(combat!.hpMax * BALANCE.balloon.crash))), { drown: true });
    hud.say('<span style="color:#ffb08a">Your balloon was shot down!</span> You crawl out of the wreck and start patching it.');
    return true;
  }
  function balloonTick(dt: number, t: number) {
    ballSay = Math.max(0, ballSay - dt);
    if (ball && !invc.inv.bag.includes(ball.item)) { leaveBalloon(true); ball = null; }          // sprzedany albo odłożony
    if (hero.flying && (combat!.dead || world.inInterior)) leaveBalloon(true);
    if (!ball) { ballView.draw(null); return; }
    if (hero.flying) {
      ball.g = heroG();
      if (canLand(ball.g, siegeGround)) ballSafe = ball.g;
      const ev = stepBalloon(ball, dt);
      if (ev === 'down') { leaveBalloon(false); sfx.play('dodge'); hud.float('You climb out of the basket', '#c8e0ff'); }
    }
    const f = hero.flying, k = balloonFrame(ball, !!f && hero.moving, t), alt = altitude(ball);
    if (f) { f.lift = alt + basketLift(hero.dir, k); f.speed = ball.state === 'fly' ? flySpeed(ball.cls) : 0; ballDir = hero.dir; }
    ballView.draw({ g: ball.g, dir: ballDir, k, alt, at: f ? [hero.sx, hero.sy] : undefined, hp: ball.hp / balloonHp(ball.item) });
  }
  let ballDir = 'SE';
  /** po zdjęciu balonu: kiedy wolno rzucić następną bombę i kiedy powłoka będzie połatana (s zegara gry) */
  const ballRest = { bomb: 0, patch: 0 };
  const nowS = () => performance.now() / 1000;
  function manSiege() {
    if (!onager.cat || hero.boating || hero.swimming) return;
    combat!.stand(); combat!.cancelCast(); combat!.setTarget(null);
    hero.path = [];
    onager.manned = true;
    siegeHp = combat!.hp;
    hud.float('WSAD push · mouse aim · LMB fire · F leave', '#ffe8a0');
  }
  /** cel katapulty: potwór pod kursorem albo punkt ziemi pod kursorem, liczony od maszyny (kamera stoi na niej, więc cel nie ucieka przy obrocie) */
  const siegeAim = (): Vec => groundAim(onager.cat!.g);
  /** potwór pod kursorem albo punkt ziemi pod kursorem liczony od miejsca o */
  function groundAim(o: Vec): Vec {
    const wx = Math.floor((controls.x - stage.x) / camera.zoom), wy = Math.floor((controls.y - stage.y) / camera.zoom), m = mobs.at(wx, wy);
    if (m) return [m.pos[0], m.pos[1]];
    const [x, y] = world.toScreenGlobal(o[0], o[1]), [du, dv] = screenToWorld(wx - x, wy - y);
    return [o[0] + du, o[1] + dv];
  }
  function fireSiege(first: boolean) {
    const c = onager.cat!;
    if (c.load < 1) { if (first) hud.float(`Loading… ${Math.ceil((1 - c.load) * BALANCE.catapult.load)} s`, '#c8bca4'); return; }
    const aim = siegeAim(), s = shootStone(c, aim, Math.random);
    if (!s) {
      const room = crewAt(c.g, Math.atan2(aim[1] - c.g[1], aim[0] - c.g[0]), siegeGround);
      if (first) hud.float(room ? 'Wait until it turns to the target' : 'No room to turn that way', '#c8bca4');
      return;
    }
    sfx.play('bow'); sfx.play('dodge');
    online?.sendStone([...s.from, ...s.to, s.time]);
    onager.fire(s, (at) => {
      sfx.play('quake');
      camera.shake(0.35, 3);
      for (const m of [...mobs.alive()]) {
        const dmg = stoneDamage(combat!.progress.level, Math.hypot(m.pos[0] - at[0], m.pos[1] - at[1]));
        if (dmg > 0) combat!.hit(m, dmg, { type: 'blunt', quiet: true, sure: true });
      }
      trees.blast(at[0], at[1], BALANCE.catapult.treeRadius);
    });
    if (c.hp <= 0) wreckSiege();
  }
  function wreckSiege() {
    const id = onager.cat!.item, bi = invc.inv.bag.indexOf(id);
    if (bi >= 0) invc.inv.bag[bi] = null;
    delete siegeWear[id];
    leaveSiege();
    onager.wreck();
    invc.onChange(false);
    sfx.play('quake');
    hud.say('Your catapult falls to pieces.');
    savePos();
  }
  /** co klatkę przed ruchem bohatera: rozstawianie, pchanie (md – kierunek z WSAD), obrót za kursorem, ładowanie, uszkodzenia */
  function siegeTick(dt: number, t: number, md: [number, number] | null) {
    const c = combat!, K = BALANCE.catapult;
    if (siegeSetup) {
      const S = siegeSetup;
      if (c.dead || world.inInterior || c.hp < S.hp) cancelSetup(!c.dead);
      else {
        S.hp = c.hp;
        S.t += dt;
        const air = isBalloon(S.id), T = air ? BALANCE.balloon.setup : K.setup;
        showUnroll(Math.min(1, S.t / T), T - S.t, air ? 'Inflating the balloon' : 'Setting up the catapult', t);
        if (S.t >= T && air) {
          ball = newBalloon(S.id, S.g, Math.max(0, ballRest.bomb - nowS()));
          ballDir = hero.dir;
          siegeSetup = null;
          sfx.play('fire');
          hud.float(`Your ${ITEMS[S.id].name} is ready! Press F next to it`, '#c8e0ff');
        } else if (S.t >= T) {
          onager.cat = newCatapult(S.id, S.g, S.a, siegeWear[S.id] ?? 0);
          siegeSetup = null;
          sfx.play('pickup');
          hud.float(`Your ${ITEMS[S.id].name} is ready! Press F next to it`, '#c8e0ff');
        }
      }
    }
    const m = onager.cat;
    if (m && !invc.inv.bag.includes(m.item)) { leaveSiege(); onager.pack(); }      // sprzedana albo odłożona
    if (onager.manned && (c.dead || world.inInterior || !onager.cat)) leaveSiege();
    if (!onager.cat || !onager.manned) { if (!helping || !helpTick()) hero.crewing = null; onager.update(dt, false, null, false); return; }
    onager.crew = others?.list.some((o) => { const q = others!.pose(o); return q?.help === online?.id && !!q?.help && helps(onager.cat!, [q.cx * world.size + q.u, q.cy * world.size + q.v]); }) ? 2 : 1;
    const k = onager.cat, aim = siegeAim();
    let push = 0;
    const to = md ? Math.atan2(md[1], md[0]) : Math.atan2(aim[1] - k.g[1], aim[0] - k.g[0]);
    // przeszkoda po drodze (drzewo, skarpa) nie blokuje obrotu, jeśli w kierunku docelowym jest miejsce
    const a = turned(k.a, to, dt), a0 = k.a;
    if (crewAt(k.g, a, siegeGround) || crewAt(k.g, to, siegeGround)) k.a = a;
    const turning = Math.abs(k.a - a0) > 1e-4;
    if (md && Math.cos(to - k.a) > 0.9) {
      const sp = HERO_SPEED * bridge.speed * pushSpeed(onager.crew), g: Vec = [k.g[0] + Math.cos(k.a) * sp * dt, k.g[1] + Math.sin(k.a) * sp * dt];
      if (rolls(g, k.a, siegeGround)) { k.g = g; push = sp; }
    }
    if (!push) onager.reload(dt);                                          // w ruchu nikt nie ładuje
    const at = crewAt(k.g, k.a, siegeGround) ?? crewSpot(k, 0, K.rears[K.rears.length - 1]);
    const pu = hero.u, pv = hero.v;
    hero.u = at[0] - world.cx * world.size; hero.v = at[1] - world.cy * world.size;
    hero.upper = false;
    // obracanie: bohater drobi kroki po łuku za maszyną (chód w tempie przesunięcia, wolniej niż marsz)
    const arc = turning && dt > 0 ? Math.min(Math.hypot(hero.u - pu, hero.v - pv) / dt, HERO_SPEED * 0.45) : 0;
    hero.crewing = { dir: [Math.cos(k.a), Math.sin(k.a)], speed: push || (turning ? Math.max(arc, HERO_SPEED * 0.25) : 0) };
    if (c.hp < siegeHp) { k.hp -= siegeHp - c.hp; if (k.hp <= 0) { k.hp = 0; wreckSiege(); } }
    siegeHp = c.hp;
    onager.update(dt, push > 0, md ? null : clampShot(k, aim), facing(k, aim));
  }
  /** łódź: rozwijanie zwoju (przerwanie ciosem), wsiadanie / wysiadanie (F 3 s), cios w łodzi niszczy łódź, klatki */
  function boatTick(dt: number, t: number) {
    const c = combat!;
    if (boat.state === 'unpack') {
      if (c.dead || world.inInterior || c.hp < unpackHp) { boat.cancelUnpack(); hud.float('You stop unrolling the scroll', '#ffb08a'); }
      else {
        boat.unpackT += dt;
        const p = Math.min(1, boat.unpackT / BALANCE.boat.unpack);
        showUnroll(p, BALANCE.boat.unpack - boat.unpackT, 'Unpacking the boat', t);
        if (p >= 1) {
          boat.launch(hero.dir);
          sfx.play('splash_big');
          hud.float(`Your ${ITEMS[boat.item]?.name ?? 'boat'} is on the water! Hold F next to it to get in`, '#c8e0ff');
        }
      }
    }
    if (boat.state !== 'unpack' && scrollT < 0 && !siegeSetup && scrollFx.parent) { scrollFx.clear(); scrollFx.removeFromParent(); }
    if (boat.state !== 'unpack' && scrollT < 0 && !siegeSetup && unpackUi.parent) unpackUi.removeFromParent();
    // przytrzymanie F: 3 s fioletowego kółka nad głową; puszczenie, ruch albo cios – przerwanie
    if (boardHold) {
      const h = heroG(), near = boat.state === 'moored' && Math.hypot(boat.g[0] - h[0], boat.g[1] - h[1]) <= 56;
      const ok = fHeld && !c.dead && !hero.moving && (boardHold.mode === 'board' ? near : boat.state === 'on');
      if (!ok) boardHold = null;
      else {
        boardHold.t += dt;
        const p = Math.min(1, boardHold.t / BALANCE.boat.hold);
        if (holdRing.parent !== world.layer) world.layer.addChild(holdRing);
        holdRing.position.set(Math.round(hero.sx), Math.round(hero.sy - 84 + (hero.boating ? hero.boatSeat[1] : 0)));
        drawRing(p);
        if (p >= 1) {
          const C = world.size;
          if (boardHold.mode === 'board') {
            const g = boat.board();
            hero.u = g[0] - world.cx * C; hero.v = g[1] - world.cy * C; hero.path = [];
            boatHp = c.hp;
            sfx.play('splash');
            hud.float('You get into the boat (WSAD to row, hold F to get out)', '#c8e0ff');
          } else {
            boat.leave(h);
            const land = landNear(44);
            if (land) { hero.u = land[0] - world.cx * C; hero.v = land[1] - world.cy * C; hero.path = []; }
            sfx.play('splash');
            hud.float(land ? 'You step ashore' : 'You slip out of the boat into the water', '#c8e0ff');
          }
          boardHold = null;
        }
      }
    }
    if (!boardHold && holdRing.parent) { holdRing.clear(); holdRing.removeFromParent(); }
    if (boat.state === 'moored') {
      if (boat.moored.parent !== world.layer) world.layer.addChild(boat.moored);
      const C = world.size;
      boat.updateMoored(t, world.inInterior ? null : (gu, gv) => {
        const u = gu - world.cx * C, v = gv - world.cy * C;
        if (u < -C * 0.5 || v < -C * 0.5 || u > C * 1.5 || v > C * 1.5) return null;
        if (!world.isLoaded(Math.floor(gu / C), Math.floor(gv / C))) return null;     // np. łódź w Riverbank, bohater za mgłą
        const [x, y] = world.toScreenGlobal(gu, gv);
        return [x, y, Math.round(depthOf(u, v)) * 10 + 6];
      });
    } else boat.updateMoored(t, null);
    if (boat.state === 'on') {
      if (c.dead || world.inInterior) boat.pack();
      else if (c.hp < boatHp) {
        // cios w łodzi trafia w łódź (wytrzymałość wg klasy)
        if (!boat.damage((boatHp - c.hp) * 2)) floaters.add(hero.sx, hero.sy - 96, `Boat ${Math.round((boat.hp / boat.hpMax) * 100)}%`, '#c8e0ff');
      }
      boatHp = c.hp;
      // łódź tylko na wodzie – gdy pod nią ląd (np. wyspa po obrocie), bohater wychodzi, łódź zostaje przy nim
      if (boat.state === 'on' && !world.swimGlobal(...heroG())) boat.pack();
    }
    // rozpad łodzi: zwój przepada, bohater w wodzie
    if (boat.state === 'sink' && boatPrev === 'on') {
      const bi = invc.inv.bag.indexOf(boat.item);
      if (bi >= 0) { invc.inv.bag[bi] = null; invc.onChange(false); }
      sfx.play('die_skeleton');
      hud.say('Your boat breaks apart and sinks. You will have to swim!');
      savePos();
    }
    boatPrev = boat.state;
    boat.update(dt);
  }
  // podpowiedź interakcji nad najbliższym obiektem: „[F] Talk”, „[F] Chop the tree”…
  const promptLabel = nameLabel('', 0xffe6a0);
  let promptT = 0;
  // krzesła i hokery we wnętrzu (karczma)
  const interiorSeats = () => {
    const d = world.inInterior ? curDoor() : null;
    if (!d) return [];
    const C = world.size;
    return (d.it.seats ?? []).map((s) => ({ g: [world.cx * C + s.u, world.cy * C + s.v] as [number, number], face: s.face, h: s.h, front: !!s.front }));
  };
  const prevChange = invc.onChange;
  invc.onChange = (g) => { prevChange(g); if (shop.open) shop.render(shopState()); trackQuests(); };
  bridge.speed = invc.stats.speed;
  hud.setInventory(invc.view());
  hud.setHeroSheet(hero.sheet as CharSheet);
  const mobEvents: MobEvent[] = [];
  const guards = new GuardManager(world, atlas, world.layer, mobs, floaters, info.guards ?? [], info.patrols ?? []);
  guards.onKill = (m) => combat!.assistKill(m);
  // straż Tornemii osobno: numery strażników Stilden są w zleceniu z ale
  const T = info.tornemia, cityGuards = T ? new GuardManager(world, atlas, world.layer, mobs, floaters, T.guards, T.patrols) : null;
  const allGuards = [...guards.guards, ...(cityGuards?.guards ?? [])];
  const cityLife = T ? new TornemiaLife(world, atlas, world.layer, T) : null, herds = T ? new Herds(world, atlas, world.layer, T) : null;
  for (const g of allGuards) xray.add({ view: g.c, body: g.s, frame: () => g.frame || 'hero_S_idle0', kind: 'npc', source: guards.sheet });
  const fountain = new Fountain(world, 1.5 * world.size, 1.5 * world.size);
  // Old Tomas zastąpiony w porcie przez Stephena (łowienie) i kapitana Borro (szkutnictwo, smoła i liny) – STRUCT_FOLK; Golin w kuźni
  const folk = new Townfolk(world, atlas, world.layer, mobs, floaters, [...(info.folk ?? []).filter((f) => f.name !== 'Old Tomas'), ...STRUCT_FOLK, ...tornemiaFolk(info)]);
  folk.onKill = guards.onKill;
  // arkusze strażników i mieszkańców na GPU zawczasu (po jednym na klatkę) – bez zacięcia, gdy miasto pierwszy raz jest widoczne
  for (const sh of new Set([guards.sheet, ...folk.folk.map((f) => f.sheet)])) if ('source' in sh) world.preUpload((sh as { source: TextureSource }).source);
  // spacery: Liwia bardzo powoli wokół fontanny, Mitrandus między fontanną a drzwiami katedry (15% szybkości bohatera)
  {
    const H = world.size / 2, slow = HERO_SPEED * 0.15;
    const ring: [number, number][] = Array.from({ length: 8 }, (_, k) => [H + Math.cos(-Math.PI / 2 - k * Math.PI / 4) * 96, H + Math.sin(-Math.PI / 2 - k * Math.PI / 4) * 96]);
    folk.stroll('Liwia', { route: ring, speed: slow, pause: 2.5 });
    folk.stroll('Mitrandus', { route: [[H + 98, H + 30], [H - 150, H + 262]], speed: slow, pause: 8 });
    // kapitan Borro bardzo powoli przechadza się po molo (od nabrzeża do głowicy i z powrotem)
    folk.stroll('Captain Borro', { route: CAPTAIN_ROUTE, speed: HERO_SPEED * 0.12, pause: 6 });
    folk.stroll('Golin', { route: GOLIN_ROUTE, speed: HERO_SPEED * 0.1, pause: 9 });
  }
  for (const f of folk.folk) xray.add({ view: f.c, body: f.s, frame: () => f.frame || 'hero_S_idle0', kind: 'npc', get source() { return f.sheet; } });
  // znacznik zadania nad NPC: żółty „!” – zadanie do wzięcia, „?” – można oddać (pixel art, rysowany kodem)
  const questMark = (q: boolean) => {
    const g = new Graphics();
    const px = (x: number, y: number, w: number, h: number, c: number) => g.rect(x, y, w, h).fill(c);
    if (!q) { px(-3, -14, 6, 12, 0x2a1a08); px(-3, 0, 6, 5, 0x2a1a08); px(-2, -13, 4, 10, 0xffd84a); px(-2, 1, 4, 3, 0xffd84a); px(-2, -13, 1, 10, 0xfff3b0); }
    else {
      for (const [x, y, w, h] of [[-5, -15, 10, 4], [3, -13, 4, 7], [-1, -8, 5, 4], [-2, -5, 4, 4], [-2, 0, 4, 5]]) px(x - 1, y - 1, w + 2, h + 2, 0x2a1a08);
      for (const [x, y, w, h] of [[-4, -14, 8, 2], [3, -12, 2, 5], [0, -7, 3, 2], [-1, -5, 2, 3], [-1, 1, 2, 3]]) px(x, y, w, h, 0xffd84a);
    }
    g.visible = false;
    return g;
  };
  const liwia = folk.folk.find((f) => f.def.name === 'Liwia');
  const markOffer = questMark(false), markTurnIn = questMark(true);
  if (liwia) liwia.c.addChild(markOffer, markTurnIn);
  // znaki nad Walle'em i Gormem (nowe zlecenie / do oddania)
  const jobMarks = ([['Walle', WALLE_JOBS], ['Gorm the Woodcutter', ['logs']]] as [string, JobId[]][]).flatMap(([name, ids]) => {
    const f = folk.folk.find((x) => x.def.name === name);
    if (!f) return [];
    const offer = questMark(false), turnin = questMark(true);
    f.c.addChild(offer, turnin);
    return [{ f, ids, offer, turnin }];
  });
  // znaki sojuszu: „!” – Odric (zadanie do wzięcia) i przywódcy, z którymi trzeba porozmawiać, „?” – powrót do Odrica
  const allyMark = (name: string): 'offer' | 'turnin' | null => {
    if (name === ODRIC) return allyState.stage === 'none' ? 'offer' : allyState.stage === 'active' && allMet(allyState) ? 'turnin' : null;
    const race = leaderByName(name);
    return race && allyState.stage === 'active' && !allyState.met.includes(race) ? 'offer' : null;
  };
  const allyMarks: { name: string; view: Container; y: () => number; offer: Graphics; turnin: Graphics }[] = [];
  addAllyMark = (name, view, tall) => {
    if (name !== ODRIC && !leaderByName(name)) return;
    const offer = questMark(false), turnin = questMark(true);
    view.addChild(offer, turnin);
    allyMarks.push({ name, view, y: tall, offer, turnin });
  };
  for (const f of folk.folk) addAllyMark(f.def.name, f.c, () => f.tall + 14);
  // ---------------- dziennik: wpisy, miejsca na mapie, nawigacja
  /** punkt w budynku: NPC o imieniu zaczynającym się od name (kupiec / karczmarz – npc) */
  const staffAt = (room: string, name: string): [number, number] => {
    const it = info.interiors?.[room], s = it?.staff?.find((x) => x.name.startsWith(name));
    return s ? [s.u, s.v] : it?.npc ? [it.npc[0] + 56, it.npc[1]] : it?.spawn ?? [0, 0];
  };
  const cem = info.cemetery, scrollAt = info.interiors?.[SCROLL_LEVEL]?.dungeon?.chests[0];
  function entries(): QuestEntry[] {
    return questEntries({
      liwia: { stage: quest.stage, kills: quest.kills, need: QUEST_KILLS }, sf: sfState, mere: mereState, ally: allyState, jobs, cls: char.cls, race: char.race, count: jobCtx().count, fishIds,
      guards: guards.guards.map((g) => [g.pos[0], g.pos[1]]), folk: (n) => { const f = folk.folk.find((x) => x.def.name === n); return f ? [f.pos[0], f.pos[1]] : [1.5 * world.size, 1.5 * world.size]; },
      staff: staffAt, graveyard: cem ? [(cem.u0 + cem.u1) / 2, (cem.v0 + cem.v1) / 2] : [0, 0], berries: BERRY_SPOTS.map((b) => [b[0], b[1]]), toadstools: TOAD_SPOTS.map((b) => [b[0], b[1]]),
      scroll: scrollAt ? [scrollAt.u, scrollAt.v] : [0, 0],
    });
  }
  /** miejsce celu na mapie świata (we wnętrzu – drzwi na świat) */
  function worldSpot(p: Spot): [number, number] {
    if ('g' in p) return p.g;
    const d = doors.find((x) => x.key === p.in), o = d && outPos(d);
    return o ? [o.cx * world.size + o.u, o.cy * world.size + o.v] : heroG();
  }
  /** dokąd teraz iść (lokalnie w komórce): cel, drzwi do niego albo wyjście z budynku, w którym jest bohater */
  function navPoint(p: Spot): [number, number] {
    const C = world.size, here = curDoor(), local = (g: [number, number]): [number, number] => [g[0] - world.cx * C, g[1] - world.cy * C];
    if ('in' in p) {
      if (here?.key === p.in) return p.at;
      for (let d = doors.find((x) => x.key === p.in); d; d = doors.find((x) => x.key === d!.it.parent)) {
        if (d.it.parent ? here?.key === d.it.parent : !here) return local([d.door.cx * C + d.door.u, d.door.cy * C + d.door.v]);
      }
    }
    return here ? here.it.exit : local('g' in p ? p.g : worldSpot(p));
  }
  const guide = new QuestGuide();
  let navT = 0, navTo: [number, number] | null = null, seenT = 0, mapDirty = false;
  trackQuests = () => {
    const qs = entries();
    tracker.render(qs, questLog);
    logWin.refresh();
    navT = 0;
    mapDirty = true;
  };
  trackQuests();
  /** co klatkę: strzałki nawigacji, odkrywanie mapy, znaki nad zleceniodawcami */
  function questTick(dt: number, t: number) {
    navT -= dt;
    if (navT <= 0) {
      navT = 0.5;
      const q = questLog.nav && !combat!.dead ? entries().find((x) => x.id === questLog.nav && !x.done) : null;
      const far = (p: [number, number]) => Math.hypot(p[0] - hero.u, p[1] - hero.v);
      navTo = q?.spots.map(navPoint).sort((a, b) => far(a) - far(b))[0] ?? null;
      for (const m of jobMarks) { const k = jobMark(m.ids, jobs, jobCtx()); m.offer.visible = k === 'offer'; m.turnin.visible = k === 'turnin'; }
    }
    for (let i = allyMarks.length - 1; i >= 0; i--) {
      const m = allyMarks[i];
      if (m.view.destroyed) { allyMarks.splice(i, 1); continue; }
      const k = allyMark(m.name);
      m.offer.visible = k === 'offer'; m.turnin.visible = k === 'turnin';
      m.offer.y = m.turnin.y = -m.y() + Math.round(Math.sin(t * 3) * 2);
    }
    for (const m of jobMarks) m.offer.y = m.turnin.y = -(m.f.tall + 14) + Math.round(Math.sin(t * 3) * 2);
    if (guide.g.parent !== world.layer) world.layer.addChild(guide.g);
    const h = heroH();
    guide.update(dt, [hero.u, hero.v], navTo, (u, v) => world.grid.toScreenAt(u, v, h));
    seenT -= dt;
    if (seenT <= 0) {
      seenT = 0.4;
      if (!world.inInterior && reveal(explored, ...heroG(), hero.flying ? BALANCE.explore.air : BALANCE.explore.radius)) mapDirty = true;
      if (mapDirty) { mapDirty = false; mapWin.refresh(); }
    }
  }
  world.layer.addChild(fountain.g);
  const sh0 = info.stoneHead;
  const stoneHead = sh0 ? new StoneHead(world, sh0.cx * world.size + sh0.u, sh0.cy * world.size + sh0.v, sh0.h) : null;
  stoneHead?.attach(world.layer);
  let peaceful = false;   // tylko do testów: potwory nie widzą gracza
  const mobXray = new Map<number, Parameters<Xray['add']>[0]>();

  // autozapis postaci (we wnętrzu – miejsce przed sklepem)
  const savePos = () => {
    const cd = curDoor();
    const C = world.size, sc = [Math.floor(ballSafe[0] / C), Math.floor(ballSafe[1] / C)];
    const p = combat?.dead ? respawnAt : hero.flying ? { cx: sc[0], cy: sc[1], u: ballSafe[0] - sc[0] * C, v: ballSafe[1] - sc[1] * C } : world.inInterior && cd ? outPos(cd) : { cx: world.cx, cy: world.cy, u: hero.u, v: hero.v };
    const c = combat!;
    store.upsert({ ...char, binds, pos: p, map: MAP_VERSION, played: Date.now(), level: c.progress.level, exp: c.progress.exp, points: invc.points, alloc: invc.alloc, gold: invc.gold, arrows: c.arrows, inv: invc.inv, quests: { liwia: quest, ghost: ghostState, stoneface: sfState, meremor: mereState, alliance: allyState, chests: [...openedChests], siege: siegeWear, jobs, log: questLog, map: exploredToSave(explored) }, crafting, tavern: tavernStats, skills: combat!.tree });
  };
  addEventListener('beforeunload', savePos);
  addEventListener('pagehide', savePos);
  let saveT = 0;
  const minimap = createMinimap(document.querySelector<HTMLElement>('#hud')!);

  const camera = new Camera();

  function snapCamera() {
    const [x, y] = world.grid.toScreen(hero.u, hero.v);
    camera.snap(x, y - HERO_MID - seatLift());
  }
  /** uniesienie siedzącej postaci (ławka, krzesło, hoker) – paski HP/many i kamera idą z nią w górę */
  function seatLift() { return hero.flying ? Math.round(hero.flying.lift) : hero.sitting && hero.seat ? hero.seat.lift : 0; }
  snapCamera();
  hud.zone(world.name);

  let busy = false;
  let npcTarget: Parameters<Xray['add']>[0] | null = null;
  const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000));

  /** płynne przejście do sąsiedniej komórki: przestawienie środka i układu współrzędnych */
  async function cross(dx: number, dy: number) {
    const nx = world.cx + dx, ny = world.cy + dy;
    busy = true;
    // sąsiad zwykle jest już wczytany w tle – wtedy przejście bez ekranu wczytywania
    if (!world.isReady(nx, ny)) loadingScreen.show(world.cellAt(nx, ny)?.name ?? '');
    try {
      await world.center(nx, ny);
      const C = world.size;
      hero.shift(-dx * C, -dy * C);
      combat!.shift(-dx * C, -dy * C);                 // odskok / teleport w trakcie przejścia – cel w nowych współrzędnych
      const [sx, sy] = World.screenShift(dx, dy, C);
      camera.shift(-sx, -sy);
      floaters.shift(-sx, -sy);
      spellFx.shift(-sx, -sy);
      effects.clearMark();
      hud.zone(world.name);
    } catch (err) {
      console.error(err);
    } finally {
      await loadingScreen.hide();
      busy = false;
    }
  }

  /** obrót widoku świata o 90° (wciśnięte kółko + ruch myszą w bok, albo , .); we wnętrzach wyłączony.
   *  Bez ekranu wczytywania: zdjęcie starego widoku zostaje na ekranie, potem skręca w stronę obrotu i znika,
   *  a nowy widok wjeżdża z przeciwnej strony (0,32 s). */
  async function rotateView(dir: 1 | -1) {
    if (busy || world.inInterior) return;
    busy = true;
    const W = app.screen.width, H = app.screen.height;
    const snap = app.renderer.generateTexture({ target: app.stage, frame: new Rectangle(0, 0, W, H) });
    const veil = new Sprite(snap);
    veil.anchor.set(0.5);
    veil.position.set(W / 2, H / 2);
    app.stage.addChild(veil);
    try {
      const face = worldOct(hero.dir);
      await world.rotate(dir);
      hero.reface(dirOfOct(face));                                     // obrót niczego nie przerywa: ścieżka, skok, siad, łowienie, rąbanie i czar trwają
      effects.clearMark();
      snapCamera();
      hud.say(`View rotated (${['north', 'east', 'south', 'west'][world.rot]}).`);
    } catch (err) {
      console.error(err);
    } finally {
      busy = false;
      const t0 = performance.now(), T = 320, A = (dir * 14 * Math.PI) / 180;
      spin.pivot.set(W / 2, H / 2);
      spin.position.set(W / 2, H / 2);
      const anim = () => {
        const k = Math.min(1, (performance.now() - t0) / T), e = 1 - (1 - k) ** 3;
        veil.rotation = -A * e;
        veil.scale.set(1 + 0.06 * e);
        veil.alpha = 1 - e;
        spin.rotation = A * (1 - e);
        spin.scale.set(1.06 - 0.06 * e);
        if (k < 1) return;
        app.ticker.remove(anim);
        spin.rotation = 0; spin.scale.set(1); spin.pivot.set(0, 0); spin.position.set(0, 0);
        veil.destroy({ texture: true, textureSource: true });
      };
      app.ticker.add(anim);
    }
  }
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (e.key === ',') void rotateView(-1);
    else if (e.key === '.') void rotateView(1);
  });

  /** skok (np. zwój powrotu): wygaszenie, wczytanie, ustawienie postaci */
  async function jump(cx: number, cy: number, pos: [number, number]) {
    if (busy) return;
    busy = true;
    // wczytane miejsce (np. miasto po wyjściu z budynku) – tylko krótkie wygaszenie, bez ekranu wczytywania
    const quick = world.isReady(cx, cy) || cx >= 100;   // wnętrza są małe – wczytują się w ułamku sekundy
    if (quick) await fader.out(); else { loadingScreen.show(world.cellAt(cx, cy)?.name ?? ''); await wait(FADE); }
    try {
      const moved = cx !== world.cx || cy !== world.cy;
      await world.center(cx, cy);
      if (moved) hud.zone(world.name);
      await Promise.all((curDoor()?.it.staff ?? []).flatMap((d) => (d.city ? [loadCityLooks([d.city])] : d.look ? [loadPack(d.look, true)] : [])));
      leaveSiege();
      if (hero.flying) { hero.flying = null; ball = null; }
      hero.teleport(pos);
      effects.clearMark();
      combat?.setTarget(null);
      combat?.clearShots();
      // kupiec tylko we wnętrzu sklepu
      if (npc) { xray.remove(npcTarget!); npc.destroy(); npc = null; npcTarget = null; }
      for (const st of staff) { xray.remove(st.t); st.n.destroy(); }
      staff = [];
      const here = curDoor();
      if (here) {
        const it = here.it;
        if (it.npc) {
        const n = new Npc(atlas, world.layer, {
          name: it.npcName ?? 'Mailo the Merchant', u: it.npc[0], v: it.npc[1], h: it.npcH ?? it.floor ?? 48,
          pack: it.npcPack, role: it.role ?? 'shop', face: [1, 1], lines: it.lines, behind: it.npcBehind, route: it.npcRoute,
        });
        npc = n;
        // karczmarz za barem bez obrysu przez ladę (widać go nad nią)
        npcTarget = { view: n.view, body: n.body, frame: () => n.frameName || 'hero_SE_idle0', kind: 'npc', source: n.sheet };
        if (n.role !== 'inn') xray.add(npcTarget);
        }
        for (const d of it.staff ?? []) {
          const m = new Npc(atlas, world.layer, d);
          const t = { view: m.view, body: m.body, frame: () => m.frameName || 'hero_SE_idle0', kind: 'npc' as const, source: m.sheet };
          if (d.anim !== 'pipe') xray.add(t);                // Strider siedzi za stołem – bez konturu przez blat
          staff.push({ n: m, t });
          addAllyMark(m.name, m.view, () => 82);
        }
      }
      for (const c of world.dungeonAt(cx, cy)?.chests ?? []) world.setAnim(c.anim, openedChests.has(c.id) ? 1 : 0);
      for (const d of doors) d.enter.armed = d.exit.armed = false;
      snapCamera();
    } catch (err) {
      console.error(err);
    } finally {
      if (quick) await fader.in(); else await loadingScreen.hide();
      busy = false;
    }
  }

  function goToWorld(u: number, v: number, showMark: boolean): boolean {
    const path = world.grid.pathTo(hero.u, hero.v, u, v, hero.upper);
    if (!path) return false;
    hero.path = path; hero.pathLow = world.grid.lowRoute;
    if (showMark && path.length) effects.mark(...world.grid.toScreen(...path[path.length - 1]));
    return true;
  }

  /** Mitrandus (leczy): rozmowa tylko z bliska – w zasięgu 5 kratek */
  const HEALER_TALK = 5 * 32;
  function talk(person: NonNullable<ReturnType<typeof folk.at>>) {
    combat!.setTarget(null);
    if (person.def.heal && dist(person.pos, heroG()) > HEALER_TALK) {
      hud.float(`Come closer to talk to ${person.def.name}`, '#c8bca4');
      return;
    }
    if (person.def.name === 'Liwia') {                                // Liwia: okno dialogu z zadaniem (po księdze – kamienna twarz)
      if (quest.stage !== 'done' || !sfTalk('liwia')) questUi.talk();
      return;
    }
    // Walle: zlecenia obrony miasta (najpierw rozmowa o karawanie, gdy na nią pora)
    if (person.def.name === 'Walle' && !(sfState.stage === 'active' && sfState.amara && !sfState.walle)) {
      const dl = walleDialog(jobs, jobCtx(), char.cls, char.race);
      if (dl) { combat!.stand(); hero.path = []; sfUi.show(dl); return; }
    }
    // quest „The Stone Face”: Amara, Walle, Mitrandus (Mitrandus przy tym leczy)
    const sfWho = ({ Amara: 'amara', Walle: 'walle', Mitrandus: 'mitrandus' } as Record<string, SfWho>)[person.def.name];
    // zwój Meremora: oddanie i prośba przed innymi rozmowami (poza przepisem dla woźnicy), przypomnienie – gdy nie ma nic nowszego
    const mere = person.def.name === 'Mitrandus' ? meremorDialog(mereState) : null, recipe = sfState.coach === 1 && !sfState.recipe, first = mere && !recipe && (mereState.stage === 'scroll' || (mereState.stage === 'none' && !mereLater));
    const talkMere = () => { if (!mere) return false; combat!.stand(); hero.path = []; sfUi.show(mere); return true; };
    if (mere && !first && mereState.stage === 'none') mereLater = false;
    const told = first ? talkMere() : !!sfWho && sfTalk(sfWho) || (mereState.stage === 'active' && !invc.inv.bag.includes('sea_map') && talkMere());
    if (told) {
      if (person.def.heal && !combat!.dead) { combat!.restore(); sfx.play('heal'); floaters.add(hero.sx, hero.sy - 40, 'full health and mana', '#8ae07a'); }
      return;
    }
    if (allyTalk(person.def.name)) return;
    if (person.def.kind === 'stylist') {
      combat!.stand(); hero.path = [];
      const line = canRestyle(char.race) ? folk.speak(person) : char.race === 'minotaur' ? 'Oh my, all that lovely fur! I cut hair, dear, not coats.' : 'Those braids and that beard are a work of art. I would not dare to touch them.';
      hud.say(line, person.def.name);
      floaters.say(() => [person.c.x, person.c.y - person.tall], person.def.name, line);
      if (canRestyle(char.race)) { stylistNear = person; stylistWin.show(); }
      return;
    }
    if (person.def.train) {                                             // trener rzemiosła: okno nauki
      const dl = person.def.name === 'Gorm the Woodcutter' ? gormDialog(jobs, jobCtx(), char.cls, char.race) : null;
      if (dl) { combat!.stand(); hero.path = []; sfUi.show(dl); } else trainWith(person);
      return;
    }
    if (person.def.name === 'Mitrandus' && invc.inv.bag.includes('sea_map') && dist(person.pos, heroG()) <= HEALER_TALK) { readSeaMap(person); return; }
    if (person.def.kind === 'loftus') {                                // Loftus: wyjmowanie dusz z przedmiotów
      combat!.stand(); hero.path = [];
      floaters.say(() => [person.c.x, person.c.y - person.tall], person.def.name, folk.speak(person));
      loftusNear = person; loftusWin.show();
      return;
    }
    if (person.def.shop) {                                             // straganiarka, zarządca portu: handel
      market = person;
      openShop();
      floaters.say(() => [person.c.x, person.c.y - person.tall], person.def.name, person.def.lines[0]);
      return;
    }
    const line = folk.speak(person);
    hud.say(line, person.def.name);
    floaters.say(() => [person.c.x, person.c.y - person.tall], person.def.name, line);
    if (person.def.heal && !combat!.dead) {
      combat!.restore();
      sfx.play('heal');
      floaters.add(hero.sx, hero.sy - 40, 'full health and mana', '#8ae07a');
    }
  }

  /** punkt dymka nad NPC; po wyjściu z budynku (NPC usunięty) – ostatnia pozycja */
  function npcAnchor(n: Npc): () => [number, number] {
    let p: [number, number] = [n.view.x, n.view.y - 66];
    return () => { if (!n.view.destroyed) p = [n.view.x, n.view.y - 66]; return p; };
  }

  /** Strider: wybór gry – Tavern Siege (karty) albo Tavern Knives (noże) */
  function useGame(n: Npc) {
    combat!.stand();
    hero.path = [];
    hero.faceTo(n.u, n.v);
    const line = n.speak();
    floaters.say(npcAnchor(n), n.name, line);
    hud.say(line, n.name);
    knivesWin.challenge();
  }

  /** Bogumił sprzedaje ale (i mówi jedną z kwestii) */
  function innTrade(n: Npc) {
    market = null; ellieShop = false; openShop(true);
    const line = n.speak(); floaters.say(npcAnchor(n), n.name, line); hud.say(line, n.name);
  }
  /** kupiec / karczmarz: handel albo rozmowa */
  function useNpc(n: Npc) {
    combat!.stand();
    hero.path = [];
    hero.faceTo(n.u, n.v);
    const stilden = !curDoor()?.it.stock && curDoor()?.key !== 'swan';   // zlecenia i questy – tylko u Bogumiła i Mailo
    const inn = stilden && n.role === 'inn' ? innDialog(jobs, jobCtx(), char.cls, char.race) : null;
    if (inn) { sfUi.show(inn); return; }                               // Bogumił: jad skorpiona, obok – handel
    if (n.role === 'inn') { innTrade(n); return; }
    if (stilden && n.role === 'shop' && sfTalk('mailo')) return;                  // quest: Mailo warzy miksturę uspokajającą
    market = null;
    ellieShop = false;
    openShop();
    const hello = stilden ? 'Welcome, traveller! What do you need?' : n.speak();
    floaters.say(npcAnchor(n), n.name, hello);
    hud.say(hello, n.name);
  }

  /** łodzie handlowe w Tornemii: nie da się w nie wejść – spychają płynącego na bok i płyną dalej, a wioślarz krzyczy */
  let boatStuck = 0;
  function boatShove(dt: number) {
    if (!cityLife || !world.inTornemia) return;
    const pad = hero.boating ? BOAT_HULL : 10, ring = hero.boating ? [0, 1, 2, 3, 4, 5, 6, 7] : [];
    const free = (u: number, v: number) => world.swimGlobal(u, v) && ring.every((k) => world.swimGlobal(u + Math.cos(k * Math.PI / 4) * BOAT_HULL, v + Math.sin(k * Math.PI / 4) * BOAT_HULL));
    const p = heroG(), hit = cityLife.shove(p, pad, free, dt);
    if (!hit) { boatStuck = 0; return; }
    hero.u += hit.p[0] - p[0];
    hero.v += hit.p[1] - p[1];
    // droga prowadzi w łódź albo w poprzek zacumowanej: koniec płynięcia zamiast tkwienia przy burcie
    boatStuck += dt;
    const end = hero.path[hero.path.length - 1];
    if (end && (boatStuck > 10 || hero.path.length === 1 && inHull(hit.hull, [end[0] + world.cx * world.size, end[1] + world.cy * world.size], pad))) hero.path = [];
    if (hit.shout) { floaters.say(hit.shout.at, 'Oarsman', hit.shout.line); hud.say(hit.shout.line, 'Oarsman'); }
  }

  /** okrzyk NPC co minutę (Strider woła do gry; pierwszy po 8 s od wejścia), nie w trakcie gry karczemnej */
  const SHOUT_EVERY = 60;
  function shoutTick(st: { n: Npc; shoutT?: number; shoutI?: number }, dt: number) {
    const list = st.n.def.shouts;
    if (!list?.length) return;
    st.shoutT = (st.shoutT ?? SHOUT_EVERY - 8) + dt;
    if (st.shoutT < SHOUT_EVERY || document.body.classList.contains('tsiege-on')) return;
    st.shoutT = 0;
    const line = list[(st.shoutI = ((st.shoutI ?? -1) + 1) % list.length)];
    floaters.say(npcAnchor(st.n), st.n.name, line);
    hud.say(line, st.n.name);
  }

  /** pokój woźnicy na piętrze karczmy (gdy postać jest we wnętrzu piętra) */
  const coachRoom = () => (world.inInterior && curDoor()?.key === 'tavern_up' ? curDoor()!.it.room ?? null : null);
  const inCoachRoom = () => { const r = coachRoom(); return !!r && hero.v < r.v1 && hero.u > r.u0 && hero.u < r.u1; };
  /** Tyson wpuszcza do pokoju (inside) / wyjście z pokoju na korytarz: krótkie wygaszenie i przeniesienie za drzwi */
  function enterCoachRoom(inside: boolean) {
    const r = coachRoom();
    if (!r || busy) return;
    busy = true;
    combat?.stand();
    hero.path = [];
    void (async () => {
      await fader.out();
      hero.teleport(inside ? r.inside : r.out);
      if (inside) hero.faceTo(r.bed[0], r.bed[1]);
      snapCamera();
      await fader.in();
      busy = false;
      if (inside && sfState.coach === 0) sfTalk('coachman');          // woźnica od razu krzyczy
    })();
  }
  /** woźnica w łóżku: rozmowa (quest) albo jedno zdanie */
  function talkCoach() {
    const r = coachRoom();
    if (r) hero.faceTo(r.bed[0], r.bed[1]);
    if (!sfTalk('coachman')) {
      const line = sfState.coach === 2 ? 'Thank you, friend. I just need some rest.' : 'The eyes… in the leaves…';
      hud.say(line, 'The Coachman');
      floaters.add(hero.sx, hero.sy - 70, line, '#e8e2d4');
    }
  }

  /** NPC wnętrza mówi kolejną kwestię (dymek nad głową i czat); quest „The Stone Face” – okno rozmowy */
  function sayNpc(n: Npc) {
    if (n.name === 'Dagastus') {
      combat?.stand();
      hero.path = [];
      hero.faceTo(n.u, n.v);
      n.hold = true;
      seer = n;
      sfUi.show({ who: n.name, text: DAGASTUS_INTRO, note: 'Write your question in the chat.', choices: [{ label: 'Ask a question', fx: [{ run: 'askDagastus' }] },
        { label: `Reset my skills and attributes (${BALANCE.respec.price} gold)`, next: { who: n.name, text: DAGASTUS_RESPEC, choices: [{ label: `Pay ${BALANCE.respec.price} gold`, fx: [{ run: 'respec' }] }, { label: 'Not now' }] } },
        { label: 'Goodbye' }] });
      return;
    }
    const sfWho = ({ Tyson: 'tyson', Ellie: 'ellie', Hanka: 'hanka', Coachman: 'coachman' } as Record<string, SfWho>)[n.name.replace(/^The /, '').split(' ')[0]];
    if (sfWho && sfTalk(sfWho) || allyTalk(n.name)) { hero.faceTo(n.u, n.v); return; }
    const line = n.speak();
    floaters.say(npcAnchor(n), n.name, line);
    hud.say(line, n.name);
  }

  // Dagastus (jasnowidz w katedrze): po „Ask a question” wpisy na czacie są pytaniami do niego, dopóki gracz stoi blisko.
  // Odpowiada serwer (model Claude albo gotowa wskazówka), bez połączenia – gotowa wskazówka z src/data/oracle.ts.
  let seer: Npc | null = null, asking = false, askTurn = 0, askWait: { q: string; t: number } | null = null;
  function askDagastus() {
    if (!seer) return;
    asking = true;
    hud.askChat('Ask Dagastus a question… (Enter)');
  }
  function answerSeer(text: string) {
    askWait = null;
    if (!seer || seer.view.destroyed) return;
    const t = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    hud.say(t, seer.name);
    floaters.say(npcAnchor(seer), seer.name, text, 9);
  }
  /** pytanie z czatu; false – gracz nie rozmawia z Dagastusem (zwykły czat) */
  function askSeer(q: string): boolean {
    if (!asking || !seer) return false;
    if (askWait) { hud.say('Patience… I am still looking.', seer.name); return true; }
    askWait = { q, t: online?.connected ? BALANCE.oracle.timeout + 5 : 1.2 };
    floaters.say(npcAnchor(seer), seer.name, 'Hmm…', 3);
    if (online?.connected) online.sendAsk(q);
    return true;
  }
  function seerTick(dt: number) {
    if (!seer) return;
    const gone = seer.view.destroyed || Math.hypot(seer.u - hero.u, seer.v - hero.v) > BALANCE.oracle.range;
    if (gone || (!asking && !sfUi.open)) {
      if (asking) hud.askChat(null);
      seer.hold = asking = false;
      seer = askWait = null;
      return;
    }
    if (askWait && (askWait.t -= dt) <= 0) answerSeer(localHint(askWait.q, askTurn++));
  }

  /** rozmowa z NPC wskazanym kursorem (LPM nad postacią): karczmarz, karczmarka, bard, kupiec, mieszkańcy */
  function talkHovered(): boolean {
    const h = hovered;
    if (!h) return false;
    const hg = heroG();
    if (Math.hypot(h.at[0] - hg[0], h.at[1] - hg[1]) > 260) { hud.float('Too far away to talk', '#c8bca4'); return true; }
    h.run();
    return true;
  }

  function goBench(bench: (typeof benches)[number]) {
    combat!.stand();
    combat!.setTarget(null);
    // strona ławki bliższa postaci; podejście 18 tekseli przed siedziskiem
    const C = world.size, hu = world.cx * C + hero.u, hv = world.cy * C + hero.v;
    const w = bench.n, k = w && (hu - bench.g[0]) * w[0] + (hv - bench.g[1]) * w[1] < 0 ? -1 : 1;      // ławki na murze stoją pod kątem
    const n: [number, number] = w ? [w[0] * k, w[1] * k] : bench.axis === 'u' ? [0, hv >= bench.g[1] ? 1 : -1] : [hu >= bench.g[0] ? 1 : -1, 0];
    goSeat({ g: bench.g, side: n, face: n, off: 3, h: BENCH_LIFT, front: true, dist: 18 });
  }

  function goSeat(s: SeatGoal) {
    combat!.stand();
    combat!.setTarget(null);
    wantBench = s;
    const C = world.size;
    goToWorld(s.g[0] + s.side[0] * s.dist - world.cx * C, s.g[1] + s.side[1] * s.dist - world.cy * C, true);
  }

  function goChair(c: ReturnType<typeof interiorSeats>[number]) {
    const side: [number, number] = [-c.face[0], -c.face[1]];
    // krzesło: postać przesunięta ku stołowi; hoker (front): na środku
    goSeat({ g: c.g, side, face: c.face, off: c.front ? 0 : 2, h: c.h, front: c.front, dist: 16 });
  }

  // ---------------- sterowanie: WSAD, akcje myszy i tacy, skok, unik, interakcja (F)
  const heroG = (): Vec => [world.cx * world.size + hero.u, world.cy * world.size + hero.v];
  /** wektor ekranu (px obrazu świata) → kierunek w układzie świata (u, v), z obrotem widoku */
  const screenToWorld = (dx: number, dy: number): [number, number] => unrotVec(dy + dx / 2, dy - dx / 2);
  /** punkt celowania (globalnie): potwór pod kursorem albo punkt w kierunku kursora od postaci */
  function aimPoint(): Vec {
    const wx = Math.floor((controls.x - stage.x) / camera.zoom), wy = Math.floor((controls.y - stage.y) / camera.zoom);
    const m = mobs.at(wx, wy);
    if (m) return [m.pos[0], m.pos[1]];
    const [du, dv] = screenToWorld(wx - hero.sx, wy - (hero.sy - 16));
    const h = heroG();
    return [h[0] + du, h[1] + dv];
  }
  /** kierunek ruchu z WSAD w układzie świata (wektor jednostkowy) albo null */
  function moveDir(): [number, number] | null {
    const [sx, sy] = controls.moveScreen();
    if (!sx && !sy) return null;
    const [du, dv] = screenToWorld(sx, sy / 2);              // ekran 2:1 – „w górę” to pół piksela w pionie na piksel w bok
    const l = Math.hypot(du, dv) || 1;
    return [du / l, dv / l];
  }
  // kurz przy lądowaniu po skoku (paczka glastemia_skok: 4 klatki 32×16, 15 kl./s)
  const dustFrames: Texture[] = [];
  const dustUrl = artUrl('fx/fx_kurz_ladowanie.png');
  if (dustUrl) {
    try {
      const base = Texture.from(await loadImage(dustUrl));
      base.source.scaleMode = 'nearest';
      for (let i = 0; i < 4; i++) dustFrames.push(new Texture({ source: base.source, frame: new Rectangle(i * 32, 0, 32, 16) }));
    } catch { /* bez kurzu */ }
  }
  const dusts: { s: Sprite; t: number }[] = [];
  function landDust() {
    if (!dustFrames.length) return;
    const sp = new Sprite(dustFrames[0]);
    sp.anchor.set(0.5, 1);
    sp.position.set(Math.round(hero.sx), Math.round(hero.sy) + 2);
    sp.zIndex = hero.view.zIndex + 1;
    world.layer.addChild(sp);
    dusts.push({ s: sp, t: 0 });
  }
  // na pomoście nad bramą (hero.upper) wysokość pomostu – unik i skok nie zrzucają z niego na ziemię
  const standable = (h0: number) => (u: number, v: number) => { const c = world.grid.heroCellH(u, v, hero.upper); return c > 0 && Math.abs(c - 1 - h0) <= 8; };
  const heroH = () => Math.max(0, world.grid.heroCellH(hero.u, hero.v, hero.upper) - 1);

  /** akcja przypisana do klawisza / przycisku myszy; first – pierwsze naciśnięcie (nie przytrzymanie) */
  // ---------------- wybór celu: Leczenie i Błogosławieństwo (klik na postać), czary z AIMED (klik na przeciwnika) – okrągły kursor
  let pickSkill: SkillId | null = null;
  /** cel wybrany kliknięciem: czar trzyma się go do końca rzucania, kursor można już przesunąć */
  let lock: { id: number | null; at: Vec; t: number } | null = null;
  function lockedAim(): Vec | null {
    if (!lock) return null;
    const m = lock.id !== null ? mobs.mobs.get(lock.id) : undefined;
    if (m && m.state !== 'dead') lock.at = [m.pos[0], m.pos[1]];
    return lock.at;
  }
  function lockTick(dt: number) {
    if (!lock) return;
    if (combat!.casting) lock.t = 0.3; else if ((lock.t -= dt) <= 0) { lock = null; combat!.chosen = null; }
  }
  const isAid = (s: SkillId): s is 'heal' | 'bless' => s === 'heal' || s === 'bless';
  /** Slow na najwyższej randze działa na obszar – wystarczy wskazać miejsce */
  const pickMode = (s: SkillId) => (s === 'slow' && (combat!.tree.ranks.slow ?? 1) >= BALANCE.skills.slow.areaRank ? 'point' : AIMED[s]);
  const ringCursor = (col: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" shape-rendering="crispEdges"><circle cx="16" cy="16" r="11" fill="none" stroke="#000" stroke-width="4"/><circle cx="16" cy="16" r="11" fill="none" stroke="${col}" stroke-width="2"/><rect x="15" y="15" width="2" height="2" fill="${col}"/></svg>`)}") 16 16, crosshair`;
  const TARGET_CURSOR = ringCursor('#8ae07a'), ENEMY_CURSOR = ringCursor('#ff6a4a');
  const pickCursor = () => (!pickSkill ? null : isAid(pickSkill) ? TARGET_CURSOR : ENEMY_CURSOR);
  const setPick = (s: typeof pickSkill) => {
    pickSkill = s;
    app.stage.cursor = pickCursor() ?? 'crosshair';
    app.canvas.style.cursor = pickCursor() ?? 'crosshair';          // od razu, bez czekania na ruch myszy
    if (s) hud.float(s === 'heal' ? 'Heal: click a character (or an undead monster)' : s === 'bless' ? 'Blessing: click a character' : `${nodeInfo(s).name}: click an enemy${pickMode(s) === 'point' ? ' or a place' : ''}`, isAid(s) ? '#c8f0a0' : '#ffb08a');
  };
  /** postać / potwór pod kursorem: 'self' – bohater, potwór, albo null */
  function pickUnderCursor(): 'self' | Mob | string | null {
    const wx = Math.floor((controls.x - stage.x) / camera.zoom), wy = Math.floor((controls.y - stage.y) / camera.zoom);
    const m = mobs.at(wx, wy);
    if (m) return m;
    const o = others?.under(wx, wy);
    if (o) return o.info.id;
    if (Math.abs(wx - hero.sx) <= 16 && wy <= hero.sy + 4 && wy >= hero.sy - 66) return 'self';
    return null;
  }
  /** przeciwnik pod kursorem albo tuż obok (8 pikseli świata) */
  function enemyUnderCursor(): Mob | null {
    const wx = Math.floor((controls.x - stage.x) / camera.zoom), wy = Math.floor((controls.y - stage.y) / camera.zoom);
    for (const [dx, dy] of [[0, 0], [-8, 0], [8, 0], [0, -8], [0, 8]]) { const m = mobs.at(wx + dx, wy + dy); if (m) return m; }
    return null;
  }
  function finishAim(s: SkillId) {
    const m = enemyUnderCursor();
    if (!m && pickMode(s) === 'enemy') { hud.float('Click an enemy', '#c8bca4'); return; }
    if (m && pickMode(s) === 'enemy' && !combat!.canReach(s, m)) { hud.float('Too far away', '#c8bca4'); return; }
    setPick(null);
    if (!combat!.skillReady(s)) return;
    const at: Vec = m ? [m.pos[0], m.pos[1]] : aimPoint();
    lock = { id: m?.id ?? null, at, t: 0.3 };
    combat!.chosen = m?.id ?? null;
    stopScroll(); stopChop(); stopFishing();
    combat!.perform(s, at);
  }
  function finishPick() {
    const s = pickSkill!;
    if (!isAid(s)) { finishAim(s); return; }
    const t = pickUnderCursor();
    if (!t) { hud.float('Choose a character', '#c8bca4'); return; }
    setPick(null);
    stopFishing();                                     // czar (leczenie, błogosławieństwo) przerywa łowienie
    const o = typeof t === 'string' && t !== 'self' ? others?.list.find((x) => x.info.id === t) : undefined;
    if (o) { const n = combat!.aidOther(s, o.at); if (n !== null) online?.sendAid(o.info.id, s, n); return; }
    combat!.castOn(s, typeof t === 'string' ? null : t);
  }
  addEventListener('keydown', (e) => { if (pickSkill && e.key === 'Escape') { e.stopImmediatePropagation(); setPick(null); } }, true);

  function doAction(k: BindKey, first: boolean) {
    if (busy || combat!.dead) return;
    // wybór celu: LPM – postać pod kursorem, PPM – anuluj
    if (pickSkill) {
      if (first && k === 'LMB') finishPick();
      if (!first || k === 'LMB') return;
      const same = binds[k] === pickSkill;
      setPick(null);
      if (same || k === 'RMB') return;               // ten sam klawisz albo PPM – rezygnacja; inny – od razu jego akcja
    }
    const a = binds[k];
    if (hero.flying && !a?.startsWith('pot:')) {
      if (k === 'LMB') dropBomb(first); else if (first) hud.float('Not from the basket – land first (F)', '#c8bca4');
      return;
    }
    if ((up.held || up.throwing || up.lifting) && !a?.startsWith('pot:')) {
      if (first && k === 'LMB' && up.held) throwTree(); else if (first && up.held) hud.float('Throw the tree (LMB) or put it down (F)', '#c8bca4');
      return;
    }
    if (k === 'LMB' && first && talkHovered()) return;
    if (atMachine() && !a?.startsWith('pot:')) {
      if (k === 'LMB' && onager.manned) fireSiege(first);
      else if (first) hud.float('Step away from the catapult first (F)', '#c8bca4');
      return;
    }
    if (!a) return;
    if (first) hud.flash(k);
    if ((a === 'heal' || a === 'bless') && first) {
      if (combat!.saddleBlock()) return;
      if (combat!.skillReady(a)) setPick(a);
      return;
    }
    if (a === 'heal' || a === 'bless') return;
    if (AIMED[a as SkillId]) {
      if (first && !combat!.saddleBlock() && !combat!.casting && combat!.skillReady(a as SkillId)) setPick(a as SkillId);
      return;
    }
    if (a === 'dash' || a === 'parry') { if (first) dash(); return; }
    if (a === 'mount') { if (first) toggleMount(); return; }
    if (a.startsWith('item:')) {
      if (!first) return;
      const id = a.slice(5), bi = invc.inv.bag.indexOf(id);
      if (invc.inv.eq.weapon === id) hud.float(`${ITEMS[id]?.name ?? id} is already equipped`, '#c8bca4');
      else if (bi < 0) hud.float('That weapon is not in your backpack', '#ffb08a');
      else invc.click('bag', bi);
      return;
    }
    if (!first && (a === 'sit' || a === 'pot:hp' || a === 'pot:mp')) return;
    stopScroll();
    if (a !== 'sit') stopChop();
    if (a !== 'sit' && !a.startsWith('pot:')) stopFishing();   // atak i umiejętność przerywają łowienie
    combat!.perform(a, aimPoint());
  }

  // ---------------------------------------------------------------- wierzchowiec (src/logic/mount.ts, grafika src/game/mount.ts)
  /** pozostały czas kłusa (s) i droga do następnego stuku kopyt */
  let canterT = 0, hoofT = 0;
  function dismount(msg?: string) {
    if (!hero.riding) return;
    hero.riding = null; combat!.mounted = false; canterT = 0;
    if (msg) hud.float(msg, '#c8bca4');
    refreshTray();
  }
  function toggleMount() {
    if (busy || combat!.dead) return;
    if (hero.riding) { dismount(); return; }
    const err = mountError(char.race, combat!.progress.level);
    if (err) { hud.float(err, '#ffb08a'); return; }
    if (world.inInterior || world.inDungeon) { hud.float("You can't ride in here", '#c8bca4'); return; }
    if (hero.swimming || hero.boating) { hud.float('You need dry ground to mount', '#9ad0ff'); return; }
    if (atMachine() || up.busy || hero.jumping || hero.disguise || combat!.dashing || combat!.casting) { hud.float("You can't mount right now", '#c8bca4'); return; }
    stopScroll(); stopFishing(); stopChop(); stopMine(); cancelSetup();
    combat!.stand();
    const kind = mountOf(char.race)!;
    void loadMount(kind);
    hero.riding = { kind, canter: false }; hero.rideRace = char.race; combat!.mounted = true;
    sfx.play('hoof');
    refreshTray();
  }
  /** kłus: w siodle zamiast skoku, uniku, przewrotu, szarży i teleportu */
  function gallop() {
    if (busy || combat!.dead || !hero.riding) return;
    const C = BALANCE.mount.canter;
    if (combat!.gallopCd > 0) { hud.float(`Gallop ready in ${Math.ceil(combat!.gallopCd)} s`, '#c8bca4'); return; }
    canterT = C.time; combat!.gallopCd = C.cooldown;
    floaters.add(hero.sx, hero.sy - 96, 'gallop!', '#ffe8a0');
    sfx.play('dash');
  }
  function rideTick(dt: number) {
    const R = hero.riding;
    if (!R) return;
    // zajęcia, przy których trzeba zejść na ziemię – zsiada sam
    if (combat!.dead || world.inInterior || world.inDungeon || hero.boating || hero.flying || atMachine() || combat!.sitting || hero.disguise || up.busy || siegeSetup || boat.state === 'unpack'
      || fishing.active || trees.chopping || ores.mining) { dismount(); return; }
    if (hero.swimming) { dismount(`Your ${R.kind} won't swim`); return; }
    canterT = Math.max(0, canterT - dt);
    R.canter = canterT > 0;
    if (hero.moving) { hoofT -= dt; if (hoofT <= 0) { hoofT = R.canter ? 0.13 : 0.2; sfx.play('hoof'); } }
  }

  function dash() {
    if (hero.riding) { gallop(); return; }
    if (busy || combat!.dead || hero.boating || atMachine() || up.held || up.throwing || up.lifting) return;
    stopScroll();
    // wojownik (nie minotaur): przewrót; obrona mieczem zostaje pasywna
    // unik: w stronę ruchu (WSAD), a bez ruchu – w stronę kursora
    let d = moveDir();
    if (!d) { const a = aimPoint(), h = heroG(); d = [a[0] - h[0], a[1] - h[1]]; }
    stopFishing(); stopChop();
    if (hero.disguise) { hud.float("You can't move while camouflaged", '#a8e08a'); return; }
    combat!.dodge(d[0], d[1], standable(heroH()));
  }

  /** odnowienie skoku (s) – raz na BALANCE.jumpCooldown */
  let jumpCd = 0;
  function jumpNow() {
    if (hero.riding) { gallop(); return; }
    if (busy || combat!.dead || hero.jumping || combat!.dashing || atMachine() || up.held || up.throwing || up.lifting) return;
    if (hero.disguise) { hud.float("You can't jump while camouflaged", '#a8e08a'); return; }
    if (jumpCd > 0) { hud.float(`Jump ready in ${Math.ceil(jumpCd)} s`, '#c8bca4'); return; }
    if (hero.swimming) { hud.float("You can't jump while swimming", '#9ad0ff'); return; }
    if (combat!.sitting) combat!.stand();
    let d = moveDir();
    if (!d) { const a = aimPoint(), h = heroG(), l = Math.hypot(a[0] - h[0], a[1] - h[1]) || 1; d = [(a[0] - h[0]) / l, (a[1] - h[1]) / l]; }
    // skok po prostej: 3 kafle (+1 za każde 15 Zręczności ponad 30), zatrzymuje się przed przeszkodą; na taras wyżej
    // i w dół z dowolnej wysokości (w budynkach tylko po równym)
    const D = jumpDistance(invc.stats.attrs.dex), h0 = heroH(), g = world.grid, indoors = world.indoors;
    const height = (u: number, v: number): number | null => {
      const dk = g.deckAt(u, v);
      if (dk && (hero.upper || isBridge(dk))) return dk[4];
      const c = g.cellH(...g.cellOf(u, v));
      if (c <= 0 || WorldGrid.isSwim(c) || (indoors && Math.abs(c - 1 - h0) > 8)) return null;
      return c - 1;
    };
    const { to, dh } = planJump([hero.u, hero.v], d, D, h0, height, BALANCE.terrain.jumpUp);
    stopScroll();
    stopChop();
    stopFishing();
    combat!.cancelCast();                              // skok przerywa rzucanie czaru
    hero.startJump(to, h0, dh);
    jumpCd = BALANCE.jumpCooldown;
  }

  /** najbliższy obiekt do interakcji (F) w zasięgu: rozmowa, handel, skrzynia, ławka, krzesło, drzewo */
  type Interact = { label: string; at: [number, number]; run: () => void };
  /** postać do rozmowy pod kursorem */
  let hovered: { at: [number, number]; run: () => void } | null = null;
  function nearestInteract(): Interact | null {
    const C = world.size, h = heroG();
    const cands: (Interact & { d: number })[] = [];
    const add = (gx: number, gy: number, r: number, label: string, run: () => void) => {
      const d = Math.hypot(gx - h[0], gy - h[1]);
      if (d <= r) cands.push({ d, label, at: [gx, gy], run });
    };
    if (hero.flying) return { label: ball?.state === 'fly' ? 'Land the balloon' : ball?.state === 'land' ? 'Landing…' : 'Taking off…', at: h, run: landBalloon };
    if (up.held) return { label: 'Put the tree down', at: h, run: () => { up.drop(); sfx.play('dodge'); } };
    if (up.pull || up.throwing) return null;
    if (ball && !world.inInterior && !hero.boating && !hero.swimming) add(ball.g[0], ball.g[1], BALANCE.balloon.reach, 'Take off in the balloon', flyBalloon);
    if (npc && world.inInterior) {
      const n = npc;
      add(world.cx * C + n.u, world.cy * C + n.v, 100, 'Trade', () => useNpc(n));
    }
    if (world.inInterior) for (const { n } of staff) add(world.cx * C + n.u, world.cy * C + n.v, 64, n.role === 'game' ? `Play with ${n.name}` : `Talk to ${n.def.city || curDoor()?.key.startsWith('palace') ? n.name : n.name.split(' ')[0]}`, () => (n.role === 'game' ? useGame(n) : sayNpc(n)));
    for (const f of folk.folk) if (f.c.visible) add(f.pos[0], f.pos[1], 64, f.def.train ? `Train with ${f.def.name.replace(/ the .*/, '')}` : f.def.shop ? `Trade with ${f.def.name}` : `Talk to ${f.def.name}`, () => talk(f));
    if (jobs.ales.stage === 'active' && invc.inv.mats.ale > 0) guards.guards.forEach((g, i) => { if (g.c.visible && !jobs.ales.n[i]) add(g.pos[0], g.pos[1], 64, 'Give the guard an ale', () => giveAle(i)); });
    if (stashPos && !world.inInterior) add(stashPos[0], stashPos[1], 60, 'Open the chest', () => openStash());
    if (!world.inInterior) for (const b of benches) add(b.g[0], b.g[1], 44, 'Sit on the bench', () => goBench(b));
    for (const c of interiorSeats()) add(c.g[0], c.g[1], 30, c.front ? 'Sit on the stool' : 'Sit on the chair', () => goChair(c));
    for (const t of world.treeRefs()) if (trees.choppable(t) && !trees.isDown(t)) add(t.gu, t.gv, 46, canUproot(char.race) ? (invc.stats.attrs.str < uprootStr(treeLevel(t)) ? `Uproot (needs ${uprootStr(treeLevel(t))} Strength)` : t.kind === 'oak' ? 'Uproot the oak' : 'Uproot the tree') : !hasAxe() ? 'Chop (needs an axe)' : crafting.woodcutting.lvl < treeLevel(t) ? `Chop (needs Woodcutting ${treeLevel(t)})` : t.kind === 'oak' ? 'Chop the oak' : 'Chop the tree', () => goChop(t));
    for (const p of world.planterRefs()) if (!planters.isEmpty(p)) add(p.gu, p.gv, 44, 'Pick flowers', () => pickFlowers(p));
    for (const r of forage.refs()) add(r.gu, r.gv, r.kind === 'toad' ? 34 : 44, r.kind === 'toad' ? 'Pick the purple toadstool' : 'Pick red berries', () => pickForage(r));
    if (!world.inInterior && !hero.boating) {
      for (const o of ores.active()) add(o.gu, o.gv, 48, pickReach() > 0 ? 'Mine the iron ore' : 'Mine (needs a pickaxe)', () => goMine(o));
      const hs = structs.spot('forge', 'hearth'), an = structs.spot('forge', 'anvil'), sy = structs.spot('port', 'shipyard'), ws = structs.spot('workshop', 'siege');
      add(hs[0], hs[1], 44, smeltT > 0 ? 'Smelting…' : 'Smelt iron ore', () => smelt());
      add(an[0], an[1], 40, 'Use the anvil', () => { combat!.stand(); hero.path = []; smithWin.openAnvil(); });
      const th = structs.spot('tforge', 'hearth'), ta = structs.spot('tforge', 'anvil'), tw = structs.spot('tworkshop', 'siege');
      add(th[0], th[1], 44, smeltT > 0 ? 'Smelting…' : 'Smelt iron ore', () => smelt());
      add(ta[0], ta[1], 40, 'Use the anvil', () => { combat!.stand(); hero.path = []; smithWin.openAnvil(); });
      add(tw[0], tw[1], 60, 'Build a siege machine', () => { combat!.stand(); hero.path = []; siegeWin.openWorkshop(); });
      add(sy[0], sy[1], 56, 'Build a boat', () => { combat!.stand(); hero.path = []; shipWin.openYard(); });
      add(ws[0], ws[1], 60, 'Build a siege machine', () => { combat!.stand(); hero.path = []; siegeWin.openWorkshop(); });
    }
    if (helping) return { label: 'Stop helping', at: h, run: () => { helping = null; hero.crewing = null; } };
    if (!hero.boating && !hero.swimming && !onager.manned) for (const o of others?.list ?? []) {
      const sg = others!.pose(o)?.sg;
      if (sg) add(sg[0], sg[1], BALANCE.catapult.reach, `Help ${o.info.name} with the catapult`, () => { combat!.stand(); combat!.cancelCast(); combat!.setTarget(null); hero.path = []; helping = o.info.id; });
    }
    if (onager.cat && !hero.boating) {
      if (onager.manned) return { label: 'Leave the catapult', at: h, run: leaveSiege };
      add(onager.cat.g[0], onager.cat.g[1], BALANCE.catapult.reach, 'Man the catapult', manSiege);
    }
    // łódź: wsiadanie przy pustej łodzi (z brzegu albo z wody), wysiadanie w łodzi – przytrzymanie F
    if (!world.inInterior && boat.state === 'moored') add(boat.g[0], boat.g[1], 56, 'Get into the boat (hold F)', () => startBoardHold('board'));
    if (hero.boating && boat.state === 'on') cands.push({ d: 0, label: 'Get out of the boat (hold F)', at: h, run: () => startBoardHold('leave') });
    if (inCoachRoom()) {
      const r = coachRoom()!, C = world.size;
      add(world.cx * C + r.bed[0] + 10, world.cy * C + r.bed[1] + 10, 70, 'Talk to the coachman', () => talkCoach());
      add(world.cx * C + r.inside[0], world.cy * C + r.inside[1], 40, 'Leave the room', () => enterCoachRoom(false));
    }
    if (world.inInterior && curDoor()?.key === 'ghostship' && curDoor()!.it.chest) {
      const ch = curDoor()!.it.chest!;
      add(world.cx * C + ch[0], world.cy * C + ch[1], 50, ghostState.chest ? 'The chest is empty' : "Open the captain's chest", () => openGhostChest());
    }
    const dg = world.inDungeon ? world.dungeonAt(world.cx, world.cy) : null;
    for (const c of dg?.chests ?? []) if (mereState.stage === 'active' && curDoor()?.key === SCROLL_LEVEL) add(world.cx * C + c.u, world.cy * C + c.v, 50, 'Search the chest', () => takeMeremor(c.anim)); else add(world.cx * C + c.u, world.cy * C + c.v, 50, openedChests.has(c.id) ? 'The chest is empty' : 'Open the chest', () => openDungeonChest(c, dg!.level));
    if (!world.inInterior && !hero.swimming && !fishing.active && !ores.mining) {
      const sp = fishing.near(h[0], h[1]);
      // łowisko ma pierwszeństwo przed drzewami nad brzegiem (liczy się jak bardzo bliski obiekt)
      if (sp) cands.push({ d: 12, label: !hasRod() ? 'Fish (needs a fishing rod)' : crafting.fishing.lvl < sp.lvl ? `Fish (needs Fishing ${sp.lvl})` : `Fish (level ${sp.lvl} spot)`, at: [sp.u, sp.v], run: () => startFishing(sp) });
    }
    cands.sort((a, b) => a.d - b.d);
    return cands[0] ?? null;
  }

  const controls = new Controls(app, {
    press: (k) => doAction(k, true),
    jump: () => {
      // spacja w minigierce (łowienie, ścinanie) zamiast skoku
      const hit = minigame.press();
      if (hit === null) { jumpNow(); return; }
      if (hit) { fishing.hurry(); trees.speed = 2; ores.speed = 2; fishGreen = true; if (trees.chopping) chopGreen = true; if (ores.mining) mineGreen = true; floaters.add(hero.sx, hero.sy - 96, fishing.active ? 'Perfect – faster, +10% catch chance!' : 'Perfect – twice as fast!', '#9af07a'); sfx.play('coin'); }
      else floaters.add(hero.sx, hero.sy - 96, 'Missed', '#ff8a7a');
      fishing.resolve();
    },
    interact: () => {
      if (busy || combat!.dead) return;
      const it = nearestInteract();
      if (it) it.run(); else hud.float('Nothing to interact with here', '#c8bca4');
    },
    sit: () => { if (!busy && !combat!.dead && !hero.swimming && !hero.flying && !up.busy) combat!.toggleSit(); },
    mount: () => toggleMount(),
    dash: () => dash(),
    rotate: (dir) => { void rotateView(dir); },
  });
  // kursor nad potworem: nazwy pod postaciami tylko po najechaniu myszką
  app.stage.on('globalpointermove', (e) => {
    const wx = Math.floor((e.global.x - stage.x) / camera.zoom), wy = Math.floor((e.global.y - stage.y) / camera.zoom);
    const mob = mobs.at(wx, wy);
    mobs.hoverId = mob ? mob.id : null;
    const person = mob ? null : folk.at(wx, wy);
    for (const f of folk.folk) f.label.visible = f === person;
    const guard = mob || person ? null : guards.at(wx, wy) ?? cityGuards?.at(wx, wy) ?? null;
    for (const g of allGuards) g.label.visible = g === guard;
    // NPC wnętrza pod kursorem: nazwa, kursor „rozmowa”, LPM – rozmowa (bez podchodzenia, np. zza baru)
    const C = world.size, inn = world.inInterior;
    const inNpc = mob || person || !inn ? null : [npc, ...staff.map((x) => x.n)].find((n) => n?.hit(wx, wy)) ?? null;
    if (npc) npc.label.visible = inNpc === npc;
    for (const { n } of staff) n.label.visible = inNpc === n;
    hovered = inNpc ? { at: [world.cx * C + inNpc.u, world.cy * C + inNpc.v], run: () => (inNpc === npc ? useNpc(inNpc) : inNpc.role === 'game' ? useGame(inNpc) : sayNpc(inNpc)) }
      : person ? { at: person.pos, run: () => talk(person) } : null;
    app.stage.cursor = pickCursor() ?? (hovered ? 'pointer' : 'crosshair');
    heroLabel.visible = !mob && !person && !guard && !inNpc && Math.abs(wx - hero.sx) <= 14 && wy <= hero.sy + 2 && wy >= hero.sy - 62;
  });

  // ---------------- wspólny świat (etap 2): inni gracze i czat; bez serwera gra solo jak dotąd
  others = new OtherPlayers(world, atlas, xray, boat);
  const stones = new StoneFx(world, atlas);
  /** to, co inni gracze widzą z bohatera */
  const heroPose = (): Pose => {
    const g = heroG(), m = /^hero_(?:[A-Z]{1,2}_)?([a-z]+)(\d*)(?:~\d+)?$/.exec(hero.frameName);
    const lift = hero.boating ? 0 : hero.lift;
    return {
      t: 0, cx: world.cx, cy: world.cy, u: Math.round(hero.u * 10) / 10, v: Math.round(hero.v * 10) / 10,
      h: Math.round(world.toScreenGlobalH(g[0], g[1], 0)[1] - hero.sy), z: lift, f: worldOct(hero.dir),
      a: m?.[1] ?? 'idle', k: Number(m?.[2] || 0), boat: hero.boating, up: hero.upper, hp: combat!.dead ? 0 : Math.max(0.01, Math.min(1, Math.round((combat!.hp / combat!.hpMax) * 100) / 100)),
      ...(onager.look ? { sg: [Math.round(onager.look.g[0]), Math.round(onager.look.g[1]), Math.round(onager.look.a * 100) / 100, onager.look.k] as [number, number, number, number] } : {}),
      ...(ball ? { bl: [Math.round(ball.g[0]), Math.round(ball.g[1]), worldOct(ballDir), balloonFrame(ball, !!hero.flying && hero.moving, t), Math.round(altitude(ball)), hero.flying ? 1 : 0] as NonNullable<Pose['bl']> } : {}),
      ...(up.held ? { tr: up.held.look.join(',').slice(0, 80) } : {}),
      ...(hero.riding ? { mt: (hero.riding.canter ? 2 : 1) as 1 | 2 } : {}),
      ...(helping ? { help: helping } : {}),
    };
  };
  const partyWin = new PartyWindow(document.querySelector<HTMLElement>('#hud')!, {
    online: () => !!online?.connected, myId: () => online?.id ?? '',
    nearby: () => others!.list.filter((o) => o.c.visible).map((o) => ({ id: o.info.id, name: o.info.name, level: o.info.level })),
    send: (op) => online?.sendParty(op),
  });
  hud.onParty = () => partyWin.toggle();
  mobs.onNetDeath = (m) => { sfx.play(`die_${m.kind}`); if (combat!.target === m.id) combat!.setTarget(null); };
  const plain = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  /** zgłoszenie błędu: instrukcja, opis, zrzut sceny (JPEG ≤ 1280 px) albo nagranie gry do 10 s (WebM) */
  const BUG_REC_S = 10;
  let bugDraft = '';
  function grabShot(): string | null {
    try {
      // świeża klatka i od razu kopia płótna (WebGL czyści bufor po oddaniu klatki)
      app.render();
      const src = app.canvas as HTMLCanvasElement, k = Math.min(1, 1280 / src.width), c = document.createElement('canvas');
      c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
      const g = c.getContext('2d')!; g.imageSmoothingEnabled = false; g.drawImage(src, 0, 0, c.width, c.height);
      let s = c.toDataURL('image/jpeg', 0.75);
      if (s.length > 1_900_000) s = c.toDataURL('image/jpeg', 0.5);
      return s;
    } catch { return null; }
  }
  /** nagrywa płótno gry (bez okien HTML) – kończy się po BUG_REC_S s albo przyciskiem Stop */
  function recordClip(): Promise<string | null> {
    const canvas = app.canvas as HTMLCanvasElement;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) return Promise.resolve(null);
    const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) return Promise.resolve(null);
    return new Promise((done) => {
      const stream = canvas.captureStream(20), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 700_000 }), parts: Blob[] = [];
      const bar = document.createElement('div'), lab = document.createElement('span'), stop = document.createElement('button');
      bar.className = 'bugrec'; stop.className = 'mbtn'; stop.textContent = 'Stop';
      bar.append(lab, stop); document.body.append(bar);
      const t0 = performance.now();
      const tick = setInterval(() => {
        const left = Math.max(0, BUG_REC_S - (performance.now() - t0) / 1000);
        lab.textContent = `● REC ${left.toFixed(0)} s – play the moment with the bug`;
        if (left <= 0) end();
      }, 200);
      function end() { clearInterval(tick); if (rec.state !== 'inactive') rec.stop(); }
      stop.addEventListener('click', end);
      rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop()); bar.remove();
        const blob = new Blob(parts, { type: type.split(';')[0] });
        if (!blob.size || blob.size > 2_200_000) { done(null); return; }
        const fr = new FileReader(); fr.onload = () => done(typeof fr.result === 'string' ? fr.result : null); fr.onerror = () => done(null); fr.readAsDataURL(blob);
      };
      rec.start(500);
      lab.textContent = `● REC ${BUG_REC_S} s – play the moment with the bug`;
    });
  }
  async function reportBug(media: { kind: 'shot' | 'video' | 'none'; data: string | null } | null = null) {
    if (!store.account) { staffNotice('Report a bug', 'Bug reports need the game server. Write to glastemia.com/contact instead.'); return; }
    document.querySelector('.bugform')?.remove();
    const m = media ?? { kind: 'shot' as const, data: grabShot() };
    const box = document.createElement('form'), t = document.createElement('div'), help = document.createElement('ol'), area = document.createElement('textarea');
    const opts = document.createElement('div'), prev = document.createElement('div'), msg = document.createElement('p'), row = document.createElement('div');
    const send = document.createElement('button'), cancel = document.createElement('button');
    box.className = 'staffnote panel9 bugform'; t.className = 'sn-t'; t.textContent = 'Report a bug';
    for (const s of ['Describe what went wrong and what you did just before it.', 'Attach a screenshot of this moment, or record up to 10 seconds of play showing the bug.', 'Press Send. The game team reads every report – thank you!']) { const li = document.createElement('li'); li.textContent = s; help.append(li); }
    area.rows = 4; area.maxLength = 2000; area.required = true; area.minLength = 5; area.value = bugDraft;
    area.placeholder = 'Example: I jumped off the bridge near the mill and fell through the ground.'; area.setAttribute('aria-label', 'Bug description');
    area.addEventListener('input', () => { bugDraft = area.value; });
    opts.className = 'bugopts';
    const mk = (label: string, fn: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'mbtn'; b.textContent = label; b.addEventListener('click', fn); opts.append(b); return b; };
    mk('Take a screenshot', () => { box.remove(); requestAnimationFrame(() => requestAnimationFrame(() => void reportBug({ kind: 'shot', data: grabShot() }))); });
    const recBtn = mk(`Record ${BUG_REC_S} s of play`, () => { box.remove(); void recordClip().then((v) => reportBug(v ? { kind: 'video', data: v } : { kind: 'none', data: null }).then(() => { if (!v) hud.float('Recording is not available in this browser', '#e0a050'); })); });
    if (typeof MediaRecorder === 'undefined') recBtn.disabled = true;
    mk('No attachment', () => { m.kind = 'none'; m.data = null; prev.replaceChildren(); });
    prev.className = 'bugprev';
    if (m.data && m.kind === 'shot') { const i = new Image(); i.src = m.data; i.alt = 'Screenshot'; prev.append(i); }
    else if (m.data && m.kind === 'video') { const v = document.createElement('video'); v.src = m.data; v.controls = true; v.muted = true; v.loop = true; v.autoplay = true; prev.append(v); }
    send.className = 'mbtn'; send.textContent = 'Send'; cancel.className = 'mbtn'; cancel.type = 'button'; cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => box.remove());
    row.className = 'bugrow'; row.append(send, cancel);
    box.append(t, help, area, opts, prev, msg, row);
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') box.remove(); });
    box.addEventListener('submit', async (e) => {
      e.preventDefault();
      send.disabled = true; msg.textContent = 'Sending…';
      try {
        await store.account!.bug({
          text: area.value.trim(), who: char.name,
          place: `${world.inInterior ? 'interior ' : ''}${world.cx},${world.cy} (${Math.round(hero.u)}, ${Math.round(hero.v)}) v${__APP_VERSION__}`,
          image: m.kind === 'shot' ? m.data : null, video: m.kind === 'video' ? m.data : null,
        });
        bugDraft = ''; box.remove(); hud.float('Thank you – the report was sent', '#8ae07a');
      } catch (er) { msg.textContent = er instanceof Error ? er.message : 'Could not send the report.'; send.disabled = false; }
    });
    document.body.append(box);
    area.focus();
  }
  /** okno z wiadomością od obsługi gry (ostrzeżenie, rozłączenie, przerwa techniczna) – tekst wstawiany jako tekst, nie HTML */
  function staffNotice(title: string, text: string) {
    const box = document.createElement('div'), t = document.createElement('div'), p = document.createElement('p'), ok = document.createElement('button');
    box.className = 'staffnote panel9'; box.setAttribute('role', 'alertdialog');
    t.className = 'sn-t'; t.textContent = title; p.textContent = text;
    ok.className = 'mbtn'; ok.textContent = 'OK'; ok.addEventListener('click', () => box.remove());
    box.append(t, p, ok);
    document.body.append(box);
    ok.focus();
  }
  if (store.account) store.account.onNotice = (t) => hud.say(plain(t));
  const url = serverUrl();
  if (url) {
    online = new Online(url, {
      join: () => ({ ...store.account?.ticket(char.id), key: char.id, name: char.name, race: char.race, cls: char.cls, look: char.look, gear: invc.gear(), level: combat!.progress.level, pose: heroPose() }),
      pose: () => (busy || !world.hasCurrent ? null : heroPose()),
      snap: (d) => others!.apply(d),
      sense: () => ({ cap: peaceful ? 0 : combat!.aggroCap, luck: Math.round(invc.stats.luck), hpMax: combat!.hpMax }),
      mobs: (v) => mobs.net?.apply(v),
      mobev: (e) => {
        const m = mobs.mobs.get(e.id), target = e.target !== undefined ? mobs.mobs.get(e.target) : undefined;
        if (!m || busy) return;
        if (e.t === 'heal') { if (target) combat!.onMobEvent({ type: 'heal', mob: m, target, amount: e.dmg }); }
        else combat!.onMobEvent(e.t === 'shoot' ? { type: 'shoot', mob: m, dmg: e.dmg } : { type: 'attack', mob: m, dmg: e.dmg, dmgType: e.dt, poison: e.poison });
      },
      reward: (r) => { if (combat!.dead) return; combat!.reward(r.exp, r.g); killed({ kind: r.kind, pos: r.g }, null); },
      loot: (l) => loot.spawn(l.g, l.roll, l.shared ? l.id : undefined),
      took: (k) => { const d = loot.byNet(k.id, k.part); if (!d) return; if (k.by === online!.id) d.mine = true; else loot.take(d); },
      aid: (a) => { combat!.aided(a.kind, a.n); hud.say(a.kind === 'heal' ? `${plain(a.from)} heals you.` : `${plain(a.from)} blesses you.`); },
      stone: (q) => stones.add({ from: [q[0], q[1]], to: [q[2], q[3]], t: 0, time: q[4], ...(q[5] === 'bomb' ? { kind: 'bomb' as const } : q[5]?.startsWith('tree:') ? { kind: 'tree' as const, look: q[5].slice(5).split(',') } : {}) }, () => sfx.play('quake')),
      party: (p) => partyWin.set(p),
      invite: (i) => partyWin.invited(i),
      chat: (id, name, text, party) => {
        hud.chat(name, text, party);
        let last = others!.head(id);
        if (last) floaters.say(() => (last = others!.head(id) ?? last!), name, text, 5, id);
      },
      oracle: (t) => { if (askWait) answerSeer(t); },
      sys: (t) => hud.say(plain(t)),
      staff: (m) => staffNotice(m.kind === 'warn' ? 'Warning from the game team' : m.kind === 'maintenance' ? 'Maintenance' : 'Disconnected', m.text),
      fix: (p) => { if (!busy) { hero.path = []; void jump(p.cx, p.cy, [p.u, p.v]); } },
      status: (on, n, shared) => {
        mobs.setNet(shared ? new NetMobs(mobs.mobs, (a) => online!.sendActs(a)) : null);
        combat!.setTarget(null);
        if (!on) { others!.clear(); helping = null; partyWin.set(null); return; }
        hud.realChat();
        hud.say(n > 1 ? `You are in the shared world. Players online: ${n}.` : 'You are in the shared world. Nobody else is here yet.');
      },
    });
  }
  hud.onChat = (t, party) => { if (party || !askSeer(t)) online?.sendChat(t, party); };

  window.__game = {
    online: () => ({ connected: !!online?.connected, id: online?.id ?? '', shared: !!mobs.net, party: partyWin.party, kills: combat!.kills, exp: combat!.progress.exp, level: combat!.progress.level, players: others.list.map((o) => ({ name: o.info.name, level: o.info.level, u: o.at[0], v: o.at[1], frame: o.frame, shown: o.c.visible, boat: o.back.visible })) }),
    cell: () => ({ cx: world.cx, cy: world.cy, name: world.name }),
    siege: (cmd, i, discard) => {
      if (cmd === 'open') { siege.challenge(); return true; }
      if (cmd === 'fast') { siege.fast = true; return true; }
      if (cmd === 'state') return siege.game ? JSON.parse(JSON.stringify({ sides: siege.game.sides, turn: siege.game.turn, winner: siege.game.winner })) : null;
      return i == null ? false : siege.playCard(i, discard);
    },
    hero: () => ({ u: hero.u, v: hero.v, h: heroH(), upper: hero.upper }),
    goTo: (u, v) => { combat?.setTarget(null); return goToWorld(u, v, true); },
    place: (u, v) => { hero.teleport([u, v]); snapCamera(); },
    warp: (cx, cy, u, v) => jump(cx, cy, [u, v]),
    busy: () => busy,
    outlines: () => (xray.isVisible(heroXray) ? 1 : 0),
    shop: () => ({ u: info.shop.u, v: info.shop.v }),
    door: (key) => { const d = doors.find((x) => x.key === key); return d ? { u: d.door.u, v: d.door.v } : null; },
    npcName: () => npc?.name ?? null,
    gold: () => invc.gold,
    staff: () => staff.map(({ n }) => ({ name: n.name, u: n.u, v: n.v, frame: n.frameName })),
    npcScreen: () => { if (!npc) return null; const p = npc.view.getGlobalPosition(); return [p.x, p.y - 40 * camera.zoom]; },
    heroScreen: () => [stage.x + hero.sx * camera.zoom, stage.y + (hero.sy - 30) * camera.zoom],
    mobScreen: (id) => { const m = mobs.mobs.get(id); if (!m) return null; const [x, y] = world.toScreenGlobal(m.pos[0], m.pos[1]); return [stage.x + x * camera.zoom, stage.y + y * camera.zoom]; },
    rot: () => world.rot,
    rotate: (dir) => rotateView(dir),
    mobs: () => mobs.alive().map((m) => ({ id: m.id, kind: m.kind, hp: m.hp, exp: mobDef(m).exp, state: m.state, u: m.pos[0] - world.cx * world.size, v: m.pos[1] - world.cy * world.size })),
    attack: (id) => { if (mobs.mobs.get(id)) combat!.autoTarget = id; },
    player: () => ({ hp: combat!.hp, hpMax: combat!.hpMax, mana: combat!.mana, level: combat!.progress.level, exp: combat!.progress.exp, kills: combat!.kills, dead: combat!.dead, arrows: combat!.arrows, gold: combat!.gold }),
    skill: (i) => {
      // umiejętność klasy (0 – pierwsza) wycelowana w atakowanego (autoTarget) albo najbliższego potwora
      const id = skillsOf(char.cls, char.race)[i]?.id;
      if (!id) return;
      const h = heroG(), t = combat!.autoTarget != null ? mobs.mobs.get(combat!.autoTarget) : undefined;
      const m = t ?? mobs.alive().sort((a, b) => dist(a.pos, h) - dist(b.pos, h))[0];
      combat!.perform(id, m ? [m.pos[0], m.pos[1]] : [h[0] + 30, h[1]]);
    },
    hurt: (n) => combat!.takeDamage(n),
    peace: (on) => { peaceful = on; },
    dashReady: () => combat!.dashReady,
    dash: () => dash(),
    casting: () => combat!.casting,
    mobBurn: (id) => mobs.mobs.get(id)?.burn ?? 0,
    talkToMerchant: () => { if (npc) { wantShop = true; goToWorld(npc.u + 64, npc.v, true); } },
    shopOpen: () => shop.open,
    tradeAdd: (key) => tradeAdd(key),
    trade: () => [...tradeKeys],
    openStash: () => { if (stashPos) { wantStash = true; goToWorld(stashPos[0] - world.cx * world.size + 28, stashPos[1] - world.cy * world.size, true); } },
    stashOpen: () => stashWin.open,
    moveMob: (id, u, v) => { const m = mobs.mobs.get(id); if (m) { m.pos = [world.cx * world.size + u, world.cy * world.size + v]; m.state = 'idle'; } },
    mobState: (id) => { const m = mobs.mobs.get(id); return m ? m.state : 'none'; },
    folk: () => folk.folk.map((f) => ({ name: f.def.name, u: f.pos[0] - world.cx * world.size, v: f.pos[1] - world.cy * world.size })),
    guards: () => guards.guards.map((g) => ({ u: g.pos[0] - world.cx * world.size, v: g.pos[1] - world.cy * world.size, target: g.target })),
    sitting: () => combat!.sitting,
    benches: () => benches.map((b) => ({ u: b.g[0] - world.cx * world.size, v: b.g[1] - world.cy * world.size, axis: b.axis })),
    useBench: (i: number) => goBench(benches[i]),
    seats: () => interiorSeats().length,
    music: () => music.state,
    knives: (cmd, a, b, c) => {
      if (cmd === 'open') knivesWin.challenge();
      else if (cmd === 'stake') knivesWin.start(a ?? 10);
      else if (cmd === 'act') knivesWin.act(String(b));
      else if (cmd === 'throw') knivesWin.cheatThrow(a ?? 200, b as number ?? 104, c);
      else if (cmd === 'advance') knivesWin.advance(a ?? 1);
      return knivesWin.state();
    },
    windows: () => ({ map: mapWin.open, tree: treeWin.open }),
    useSeat: (i: number) => { const s = interiorSeats()[i]; if (s) goChair(s); },
    quest: () => ({ ...quest, dialog: questUi.open }),
    questSetKills: (n: number) => { quest.kills = n; questUi.renderTracker(); },
    questDropBook: () => loot.spawn([world.cx * world.size + hero.u, world.cy * world.size + hero.v], { gold: 0, hpPot: false, mpPot: false, item: null, quest: "Liwia's Magic Book" }),
    trees: () => trees.downCount,
    planters: () => world.planterRefs().map((p) => ({ u: p.gu - world.cx * world.size, v: p.gv - world.cy * world.size, empty: planters.isEmpty(p) })),
    interactLabel: () => nearestInteract()?.label ?? null,
    planterTime: (s) => planters.update(s),
    swimming: () => hero.swimming,
    chopState: () => ({ p: trees.chopping?.p ?? -1, want: wantChop ? [wantChop.gu - world.cx * world.size, wantChop.gv - world.cy * world.size] : null, path: hero.path.length, sit: combat!.sitting, target: combat!.target }),
    mats: () => ({ ...invc.inv.mats }),
    fishSpots: () => fishing.spots.map((f) => ({ u: f.u, v: f.v, lvl: f.lvl })),
    seaLife: (spawn) => { if (spawn) seaLife.spawnNow([world.cx * world.size + hero.u, world.cy * world.size + hero.v], spawn as never); return seaLife.count; },
    crafting: () => JSON.parse(JSON.stringify(crafting)),
    minigame: () => minigame.active,
    setCraftExp: (id, exp) => { crafting[id as CraftId].exp = exp; craftWin.refresh(); },
    setGold: (g) => { invc.gold = g; invc.onChange(false); },
    fishState: () => ({ active: !!fishing.active, frame: hero.frameName }),
    fishNear: () => { const it = nearestInteract(); if (!it || !it.label.startsWith('Fish')) return null; it.run(); return it.label; },
    eat: (id) => combat!.eat(id as MaterialId),
    addMat: (id) => invc.addMaterial(id as MaterialId),
    attrs: () => ({ ...invc.stats.attrs }),
    chopNearest: () => {
      const C = world.size, h: [number, number] = [world.cx * C + hero.u, world.cy * C + hero.v];
      const t = world.treeRefs().filter((x) => !trees.isDown(x) && x.obj.visible && treeLevel(x) <= crafting.woodcutting.lvl).sort((a, b) => Math.hypot(a.gu - h[0], a.gv - h[1]) - Math.hypot(b.gu - h[0], b.gv - h[1]))[0];
      if (!t) return false;
      goChop(t);
      return true;
    },
    talkTo: (name: string) => { const p = folk.folk.find((f) => f.def.name === name); if (p) talk(p); },
    north: (cmd, a) => {
      const C = world.size, loc = (m: { pos: [number, number] }) => ({ u: m.pos[0] - world.cx * C, v: m.pos[1] - world.cy * C });
      if (cmd === 'golems') return [...mobs.mobs.values()].filter((m) => m.kind === 'golem')
        .map((m) => ({ id: m.id, order: m.order, dormant: !!m.dormant, waking: (m.wakeT ?? -1) >= 0, state: m.state, hp: m.hp, ...loc(m) }));
      if (cmd === 'spiders') return [...mobs.mobs.values()].filter((m) => m.kind === 'spider' && m.cell[0] === world.cx && m.cell[1] === world.cy)
        .map((m) => ({ id: m.id, variant: m.variant, state: m.state, ...loc(m) }));
      if (cmd === 'bandits') return [...mobs.mobs.values()].filter((m) => m.kind === 'bandit')
        .map((m) => ({ id: m.id, variant: m.variant, state: m.state, seated: !!m.seated, hp: m.hp, frame: mobs.view(m.id)?.frame ?? '', atk: m.atkT >= 0, ...loc(m) }));
      if (cmd === 'weaken' && a != null) { const m = mobs.mobs.get(a); if (m) { m.heroDmg = (m.heroDmg ?? 0) + m.hp - 1; m.hp = 1; } return !!m; }
      if (cmd === 'campLoot') { loot.spawn(heroG(), { gold: 0, hpPot: false, mpPot: false, item: null, mats: Object.keys(BALANCE.banditLoot) }); return true; }
      if (cmd === 'night') return nightAmount(world.info, world.cx * C + hero.u, world.cy * C + hero.v);
      if (cmd === 'poison') return combat!.poisonT;
      if (cmd === 'kill' && a != null) { const m = mobs.mobs.get(a); if (m) { m.dormant = false; m.wakeT = -1; damageMob(m, 1e6); } return m?.state ?? null; }
      return null;
    },
    sf: (cmd, a) => {
      if (cmd === 'state') return { ...sfState, dialog: sfUi.open, tracker: tracker.text('stoneface') };
      if (cmd === 'ally') return { ...allyState, met: [...allyState.met], herd: herds?.animals.map((x) => ({ kind: x.kind, g: x.g, act: x.act, on: x.c.visible })) ?? [] };
      if (cmd === 'allyStart') { allyRun('start'); return true; }
      if (cmd === 'allyMet') { for (const l of LEADERS) allyRun(`met:${l.race}`); return true; }
      if (cmd === 'liwiaDone') { quest.stage = 'done'; questUi.renderTracker(); sfUi.renderTracker(); return true; }
      if (cmd === 'talkStaff') { const n = [npc, ...staff.map((x) => x.n)].find((x) => x?.name.startsWith(String(a))); if (!n) return false; if (n === npc) useNpc(n); else sayNpc(n); return true; }
      if (cmd === 'forage') { const C = world.size; return forage.refs().map((r) => ({ kind: r.kind, cx: Math.floor(r.gu / C), cy: Math.floor(r.gv / C), u: r.gu - Math.floor(r.gu / C) * C, v: r.gv - Math.floor(r.gv / C) * C })); }
      if (cmd === 'pickForage') { const r = forage.refs()[Number(a)]; if (r) pickForage(r); return !!r; }
      if (cmd === 'coachBed') return world.coachBed && !world.coachBed.destroyed ? world.coachBed.label : null;
      if (cmd === 'room') return { room: coachRoom(), inside: inCoachRoom() };
      if (cmd === 'shop') return { open: shop.open, ellie: ellieShop, market: market?.def.name ?? null };
      if (cmd === 'closeShop') { closeShop(); return true; }
      return null;
    },
    // zlecenia, dziennik, odkryta mapa i strzałki nawigacji (testy)
    quests: (cmd, a, b) => {
      if (cmd === 'accept' || cmd === 'done') return runJob(a as JobId, cmd === 'done');
      if (cmd === 'count') { jobs[a as JobId].n = { ...jobs[a as JobId].n, ...(b as Record<string, number>) }; trackQuests(); }
      if (cmd === 'ale') giveAle(Number(a));
      if (cmd === 'nav') logWin.toggleNav(a as QuestEntry['id']);
      if (cmd === 'reveal') { reveal(explored, ...(a as [number, number]), Number(b)); mapDirty = true; }
      return { jobs, log: questLog, map: exploredToSave(explored), entries: entries(), nav: navTo, arrows: guide.g.visible, ready: Object.fromEntries((Object.keys(jobs) as JobId[]).map((id) => [id, jobReady(id, jobs, jobCtx())])) };
    },
    onBench: () => !!hero.seat && combat!.sitting,
    heroDir: () => hero.dir,
    heroFrame: () => hero.frameName,
    mount: (a) => { if (a === 'toggle') toggleMount(); if (a === 'gallop') gallop(); return { riding: hero.riding ? { ...hero.riding } : null, cd: combat!.gallopCd, dmg: combat!.mounted }; },
    binds: () => ({ ...binds }) as Record<string, string>,
    learn: (id, rank = 1) => { let ok = false; combat!.tree.points += rank; for (let i = 0; i < rank; i++) ok = learnSkill(id as NodeId); return ok; },
    // umiejętność po id: w potwora o danym id albo tam, gdzie kursor
    cast: (id, mob) => { const m = mob != null ? mobs.mobs.get(mob) : undefined; combat!.perform(id as ActionId, m ? [m.pos[0], m.pos[1]] : aimPoint()); },
    refill: () => { combat!.hp = combat!.hpMax; combat!.mana = combat!.manaMax; },
    pets: () => combat!.more.arc.petState(),
    portalOpen: () => combat!.more.arc.portalOpen,
    summon: (el) => combat!.more.arc.summonNow(el as Elem | 'off'),
    skills: () => ({ ranks: { ...combat!.tree.ranks }, points: combat!.tree.points, order: combat!.skills.map((s) => s.id), camo: combat!.more.camo, waterWalk: combat!.more.waterWalk, dark: combat!.more.darkT, combo: combat!.more.comboing }),
    craft: (cmd: string, a?: unknown) => {
      const C = world.size, h = heroG();
      switch (cmd) {
        case 'ores': return ores.active();
        case 'mineNearest': {
          const o = ores.active().sort((x, y) => Math.hypot(x.gu - h[0], x.gv - h[1]) - Math.hypot(y.gu - h[0], y.gv - h[1]))[0];
          if (!o) return false;
          goMine(o); return true;
        }
        case 'mineState': return ores.mining ? ores.mining.p : null;
        case 'spot': { const [s1, s2] = String(a).split(':'); const g = structs.spot(s1 as 'forge' | 'port', s2); return { cx: Math.floor(g[0] / C), cy: Math.floor(g[1] / C), u: g[0] - Math.floor(g[0] / C) * C, v: g[1] - Math.floor(g[1] / C) * C }; }
        case 'smelt': smelt(typeof a === 'number' ? a : Infinity); return smeltT;
        case 'anvil': smithWin.openAnvil(); return true;
        case 'smithAct': smithWin.act(String(a)); return smithWin.state();
        case 'smithHit': smithWin.hit(); return smithWin.state();
        case 'smith': return { ...smithWin.state(), open: smithWin.open };
        case 'smithClose': smithWin.close(); return true;
        case 'yard': shipWin.openYard(); return true;
        case 'yardAct': shipWin.act(String(a)); return shipWin.state();
        case 'yardCheat': shipWin.cheatStage(Number(a)); return shipWin.state();
        case 'siege': siegeWin.openWorkshop(); return true;
        case 'siegeAct': siegeWin.act(String(a)); return siegeWin.state();
        case 'siegeCheat': siegeWin.cheatStage(Number(a)); return siegeWin.state();
        case 'siege?': return { ...siegeWin.state(), open: siegeWin.open };
        case 'yard?': return { ...shipWin.state(), open: shipWin.open };
        case 'boat': return { state: boat.state, hp: boat.hp, hpMax: boat.hpMax, boating: hero.boating, swimming: hero.swimming, item: boat.item, frame: hero.frameName };
        case 'boatClick': { const id = invc.inv.bag.find((x) => isBoatItem(x)); if (!id) return false; boatClick(id); return true; }
        case 'boatTime': boat.unpackT = Number(a); return true;
        case 'boatHold': fHeld = true; boardHold = { mode: a === 'leave' ? 'leave' : 'board', t: BALANCE.boat.hold - 0.05 }; return true;
        case 'boatDamage': return boat.damage(Number(a));
        case 'city': return { on: world.inTornemia, crossbows: folk.folk.filter((f) => f.def.kind === 'crossbow').length, guards: cityGuards?.guards.length ?? 0, area: areaOf(info, heroG()) };
        case 'river': if (Array.isArray(a)) cityLife?.place(a[0] as number, a[1] as number); return cityLife?.state;
        case 'tornemiaScroll': if (a === 'give') addMats('tornemia_scroll', 1); else if (a === 'read') readTownScroll('tornemia_scroll'); return invc.inv.mats.tornemia_scroll ?? 0;
        case 'townScroll': if (a === 'time') { scrollT = BALANCE.townScroll.time - 0.05; return true; } if (a === 'give') { addMats('town_scroll', 1); return true; } if (a === 'read') readTownScroll(); return { t: scrollT, left: invc.inv.mats.town_scroll ?? 0 };
        case 'catapult': {
          const id = invc.inv.bag.find((x): x is string => isCatapult(x));
          if (a === 'click') { if (id) catapultClick(id); return !!id; }
          if (a === 'ready' && siegeSetup) siegeSetup.t = 99;
          if (a === 'load' && onager.cat) onager.cat.load = 1;
          if (a === 'hp' && onager.cat) onager.cat.hp = 1;
          return { setup: !!siegeSetup, manned: onager.manned, flying: onager.stones.flying, aimed: !!onager.cat && onager.manned && facing(onager.cat, siegeAim()), wear: { ...siegeWear }, cls: id ? catapultClass(id) : -1, cat: onager.cat && { ...onager.cat } };
        }
        // miejsce przed tarasem (24 px wyżej o kafel dalej na północ, w osi v): stawia tam bohatera, zwraca wysokości
        case 'terrace': {
          const g = world.grid, H = (u: number, v: number) => { const c = g.cellH(...g.cellOf(u, v)); return c > 0 ? g.heightAt(u, v) : 0; };
          for (let v = 200; v < world.size - 200; v += 16) for (let u = 200; u < world.size - 200; u += 16) {
            const lo = H(u, v), hi = H(u, v - 48);
            if (lo > 0 && Math.abs(hi - lo - 24) < 2 && [0, 16, 32].every((k) => Math.abs(H(u, v + k) - lo) < 1) && [48, 64, 80, 96].every((k) => Math.abs(H(u, v - k) - hi) < 1)
              && [-24, 24].every((k) => H(u + k, v) === lo && Math.abs(H(u + k, v - 48) - hi) < 1)) { hero.teleport([u, v + 16]); snapCamera(); return { u, v, lo, hi }; }
          }
          return null;
        }
        case 'climb': return hero.climbT;
        case 'uproot': {
          if (a === 'throw') throwTree();
          return { pulling: !!up.pull, p: up.pull ? up.pull.t / up.pull.T : 0, held: !!up.held, throwing: up.throwing, flying: stones.flying, frame: hero.frameName, range: throwRange(invc.stats.attrs.str) };
        }
        // pustynia (testy): potwory danego rodzaju w bieżącej grupie komórek, liczba plwocin w locie
        case 'desert': { const C = world.size; return [...mobs.mobs.values()].filter((m) => m.kind === a && m.state !== 'dead' && m.pos[1] > 8 * C).map((m) => { const cx = Math.floor(m.pos[0] / C), cy = Math.floor(m.pos[1] / C);
          return { id: m.id, kind: m.kind, state: m.state, dormant: !!m.dormant, waking: (m.wakeT ?? -1) >= 0, hp: m.hp, cx, cy, u: m.pos[0] - cx * C, v: m.pos[1] - cy * C }; }); }
        case 'venoms': return combat.venomCount;
        case 'balloon': {
          const id = invc.inv.bag.find((x): x is string => isBalloon(x));
          if (a === 'click') { if (id) balloonClick(id); return !!id; }
          if (a === 'ready' && siegeSetup) siegeSetup.t = 99;
          if (a === 'up') flyBalloon();
          if (a === 'land') landBalloon();
          if (a === 'bomb') dropBomb(true);
          if (a === 'shot') balloonHit(1e6);
          return { setup: !!siegeSetup, state: ball?.state ?? null, k: ball?.k ?? 0, g: ball?.g ?? null, flying: !!hero.flying, bombCd: ball?.bombCd ?? 0, hp: ball?.hp ?? 0, zoom: camera.zoom };
        }
        case 'powder': if (a === 'give') { addMats('flying_powder', 1); return true; } if (a === 'use') { powderAt = -1e9; return usePowder(); } return invc.inv.mats.flying_powder ?? 0;
        case 'sharks': {
          const P = mobs.sharks;
          if (a === 'hunt') P.wait = 0.01;
          return { wait: P.wait, hunter: P.hunter?.id ?? null, list: P.sharks.map((m) => ({ id: m.id, hp: m.hp, state: m.state, g: [...m.pos], seen: !!mobs.view(m.id) })) };
        }
        case 'pirates': {
          const R = mobs.raider;
          if (a === 'off' || a === 'on') mobs.raiderOff = a === 'off';
          if (Array.isArray(a)) R.put([a[0], a[1]], a[2] ?? 0);
          if (a === 'sink' || a === 'slay') combat!.hit(a === 'sink' ? R.ship : R.pirate, 99999, { sure: true });
          const o = (m: Mob) => ({ id: m.id, hp: m.hp, state: m.state, g: [...m.pos], atkT: m.atkT, seen: !!mobs.view(m.id) });
          return { ship: o(R.ship), pirate: o(R.pirate), heading: R.heading, along: R.along };
        }
        case 'ghostChest': openGhostChest(); return { ...ghostState };
        case 'ghost': return { ...ghostState };
        case 'meremor': if (a) { mereState.stage = a as MeremorState['stage']; renderMere(); } return { ...mereState, asking, waiting: !!askWait, seer: staff.find((x) => x.n.name === 'Dagastus') ? { ...(({ u, v }) => ({ u, v }))(staff.find((x) => x.n.name === 'Dagastus')!.n) } : null };
        case 'bag': return [...invc.inv.bag];
        default: return null;
      }
    },
    vitals: () => ({ hp: combat!.hp, hpMax: combat!.hpMax, mana: combat!.mana, manaMax: combat!.manaMax }),
    drops: () => loot.drops.map((d) => ({ id: d.id, kind: d.kind, item: d.item, u: d.pos[0] - world.cx * world.size, v: d.pos[1] - world.cy * world.size })),
    give: (id) => { if (!isMaterial(id)) return invc.addItem(id); invc.addMaterial(id); return true; },
    dropSizes: () => loot.drops.map((d) => [d.icon.texture.width, d.icon.width]),
    exp: (n) => combat!.addExp(n),
    levelingUp: () => hero.levelingUp,
    cursorRing: () => cursorRing.state,
    inv: () => ({ ...invc.inv, points: invc.points, armor: invc.stats.armor, str: invc.stats.attrs.str, gold: invc.gold }),
  };

  let t = 0, at = 0;
  app.ticker.add((tk) => {
    const dt = Math.min(tk.deltaMS / 1000, 0.1);
    t += dt;
    at += dt;
    world.update(t, dt);
    if (!world.hasCurrent) return;                                  // przeładowanie widoku (obrót) – chwila bez komórki
    saveT += dt;
    if (saveT > AUTOSAVE && !busy) { saveT = 0; savePos(); }
    // sterowanie: ruch WSAD (przerywa ścieżkę, wstaje z siedzenia), przytrzymane przyciski myszy powtarzają akcję
    if (!busy && !combat.dead) {
      let md = combat.dashing || up.lifting || up.throwing || hero.disguise ? null : moveDir();
      // schody w karczmie (STAIRS_* w tools/worldgen.py: stopnie od u = 309, v 4–24; „Swan”: S_U0 = 565 w tools/tornemia_inn.py): kto idzie na poręcz obok, trafia na stopnie
      if (md && md[0] > 0.3 && hero.u > 286 && hero.u < 310 && hero.v >= 22 && hero.v < 34 && curDoor()?.key === 'tavern') md = [md[0], md[1] - 0.8];
      if (md && md[0] > 0.3 && hero.u > 542 && hero.u < 566 && hero.v >= 22 && hero.v < 34 && curDoor()?.key === 'swan') md = [md[0], md[1] - 0.8];
      if (md && combat.sitting) combat.stand();
      if (md) combat.more.stopFlurry();
      if (md) { wantBench = null; wantShop = false; wantFish = null; stopChop(); stopMine(); stopScroll(); cancelSetup(); if (boat.state === 'unpack') { boat.cancelUnpack(); hud.float('You stop unpacking the boat', '#c8bca4'); } if (fishing.active) { fishing.cancel(); hud.float('You stop fishing', '#c8bca4'); } }
      hero.move = md;
      pushDir = md;
      for (const k of ['LMB', 'RMB'] as const) if (controls.held(k)) doAction(k, false);
    } else { hero.move = null; pushDir = null; }
    cursorRing.update(busy || combat.dead || world.indoors ? null : combat.readiness());
    if (!busy) {
      const grid = world.grid;
      const C = world.size;
      const ppos: [number, number] = [world.cx * C + hero.u, world.cy * C + hero.v];
      mobEvents.length = 0;
      mobs.update(dt, { pos: ppos, alive: !combat.dead && !world.indoors && !peaceful, h: heroH(), aggroCap: combat.aggroCap, flying: !!hero.flying }, mobEvents);
      mobs.updatePirates(dt, { pos: ppos, alive: !combat.dead && !world.indoors && !peaceful, aggroCap: combat.aggroCap }, mobEvents);
      for (const e of mobEvents) combat.onMobEvent(e);
      combat.update(dt);
      jumpCd = Math.max(0, jumpCd - dt);
      const gC = world.size, gx = world.cx * gC;
      questTick(dt, t);
      if (liwia) {
        const bob = -84 + Math.round(Math.sin(t * 3) * 2);
        markOffer.visible = quest.stage === 'none'; markTurnIn.visible = quest.stage === 'book';
        markOffer.y = markTurnIn.y = bob;
      }
      // Chodzenie po wodzie: na powierzchni jak po lądzie
      const onWater = !world.inInterior && !hero.upper && !hero.flying && world.swimGlobal(gx + hero.u, world.cy * gC + hero.v);
      combat.more.onWater = onWater && !hero.boating;
      hero.swimming = onWater && (hero.boating || !combat.more.waterWalk);
      combat.swimming = hero.swimming && !hero.boating;
      combat.boating = hero.boating;
      if (hero.swimming && !wasSwimming && !hero.boating) sfx.play('splash_big');
      if (hero.swimming && hero.moving && !hero.boating) { splashT -= dt; if (splashT <= 0) { splashT = 0.57; sfx.play('splash'); } } else splashT = 0.2;
      wasSwimming = hero.swimming;
      // rekiny: pływają po morzu, a do płynącego wpław podpływa jeden i gryzie
      const prey = mobs.sharks.hunter;
      const biter = mobs.updateSharks(dt, ppos, hero.swimming && !hero.boating && !combat.dead && !peaceful && world.seaGlobal(...heroG()));
      if (mobs.sharks.hunter && !prey) hud.float('A shark is coming for you – get out of the water!', '#ff8a7a');
      if (biter) combat.sharkBite(biter);
      siegeTick(dt, t, pushDir);
      uprootTick(dt, t);
      rideTick(dt);
      mobs.net?.flush(dt);
      if (onWater && !combat.dead) boatShove(dt); else boatStuck = 0;
      hero.update(grid, t, at, dt, bridge.speed * (hero.riding ? rideSpeed(hero.riding.canter) : 1) * (hero.boating ? BALANCE.boat.speed : hero.swimming ? 0.6 : 1 + (combat?.more.arc.airBuff ?? 0)));
      hero.canDrop = !world.indoors;
      balloonTick(dt, t);
      camera.air = ball && hero.flying ? altitude(ball) / BALANCE.balloon.alt : 0;
      if (hero.landed) {
        landDust(); sfx.play('dodge');
        // upadek z więcej niż dwóch tarasów boli (część zdrowia maksymalnego za każdy kolejny)
        const pct = fallDamagePct(hero.landedDrop, BALANCE.terrain.fall);
        if (pct > 0 && !combat.dead) combat.takeDamage(Math.round(combat.hpMax * pct), { drown: true });
        hero.landedDrop = 0;
      }
      for (let i = dusts.length - 1; i >= 0; i--) {
        const d = dusts[i], f = Math.floor((d.t += dt) * 15);
        if (f >= dustFrames.length) { d.s.destroy(); dusts.splice(i, 1); } else d.s.texture = dustFrames[f];
      }
      // podnoszenie łupu
      if (!combat.dead && !hero.flying) for (const d of loot.inReach([world.cx * C + hero.u, world.cy * C + hero.v])) {
        // łup wspólny dla party: bierze ten, komu przyzna go serwer (wiadomość took)
        if (d.net && !d.mine) {
          if (!d.asked && online?.connected && !(d.item && !isMaterial(d.item) && invc.inv.bag.every((x) => x))) { d.asked = true; online.sendTake(d.net[0], d.net[1]); }
          continue;
        }
        sfx.play(d.kind === 'gold' ? 'coin' : 'pickup');
        if (d.kind === 'gold') { invc.gold += d.amount; floaters.add(hero.sx, hero.sy - 44, `+${d.amount} gold`, '#ffd84a'); invc.onChange(false); }
        else if (d.kind === 'hp' || d.kind === 'mp') { invc.addPotion(d.kind); floaters.add(hero.sx, hero.sy - 44, d.kind === 'hp' ? '+ health potion' : '+ mana potion', d.kind === 'hp' ? '#ff8a8a' : '#8ab0ff'); }
        else if (d.kind === 'quest') {
          quest.stage = 'book';
          floaters.add(hero.sx, hero.sy - 44, "Liwia's Magic Book", '#c89aff');
          hud.say('You found <span style="color:#c89aff">Liwia\'s Magic Book</span>. Bring it back to Liwia in town.');
          questUi.renderTracker();
          savePos();
        }
        else if (d.item && isMaterial(d.item)) { invc.addMaterial(d.item); floaters.add(hero.sx, hero.sy - 44, `+1 ${ITEMS[d.item].name}`, '#e8d0a0'); }
        else if (d.item) { if (!invc.addItem(d.item)) { loot.skip.add(d.id); continue; } hud.say(`You got: <span style="color:#a8e0ff">${d.item ? itemName(d.item) : ''}</span>`); }
        loot.take(d);
      }
      // przez krawędź tylko do komórek tej samej grupy; za mgłę (Open Sea, pustynia) – łodzią
      const step = world.inInterior ? null : cellStep(world.cx, world.cy, hero.u, hero.v, world.size, world.gridSize,
        (x, y) => world.joined(x, y));
      if (step) void cross(step.dx, step.dy);
    }
    fog.update(t, [world.cx * world.size + hero.u, world.cy * world.size + hero.v]);
    ravens.update(t, dt);
    // mgła na końcu morza: łodzią przepływa się na Open Sea i z powrotem (łódź razem z bohaterem)
    if (!busy && !world.inInterior && info.seaEnd != null && info.fogBank) {
      const to = fogCrossing(world.cx, world.cy, hero.u, hero.v, world.size, info.seaEnd, info.fogBank);
      if (hero.flying) { /* balon zawraca przed mgłą (skyOk) */ } else if (to && !hero.boating) hud.float('The fog is too thick to swim through. You need a boat', '#c8e0ff');
      else if (to) { sfx.play('splash_big'); void jump(to.cx, to.cy, [to.u, to.v]); }
    }
    // portale (zasłonięte – mocny błękitny kontur nad światem)
    const portalOccluded = (p: Portal) => {
      const { x, y } = p.view.position;
      p.setOccluded(world.occluders(x - 14, y - 30, x + 14, y + 8, p.view.zIndex, occBuf).length > 0, t);
    };
    seerTick(dt);
    lockTick(dt);
    const inside = curDoor();
    for (const d of doors) {
      if (!d.enter.ghost.parent) xray.overlay.addChild(d.enter.ghost, d.exit.ghost);
      const inTown = world.cx === d.door.cx && world.cy === d.door.cy && !(d.key === 'cathedral' && !cathedralOpen(mereState));           // w mieście albo we wnętrzu nadrzędnym
      d.enter.view.visible = inTown;
      if (!inTown) d.enter.ghost.visible = false;
      if (inTown) {
        if (d.enter.view.parent !== world.layer) world.layer.addChild(d.enter.view);
        const pu = d.enter.u + d.enter.du, pv = d.enter.v + d.enter.dv;
        // piętro karczmy: portal na podeście u góry schodów – na wysokości z siatki chodzenia (w mieście poziom ulicy)
        const ph = d.it.parent ? world.grid.heightAt(d.enter.u, d.enter.v) : TOWN_FLOOR;
        d.enter.update(t, ...world.grid.toScreenAt(pu, pv, ph), depthOf(d.enter.u, d.enter.v));
        portalOccluded(d.enter);
        if (!busy && !hero.flying && d.enter.check(hero.u, hero.v)) void jump(d.cell.cx, d.cell.cy, d.it.spawn);
      }
      const isIn = inside === d;
      d.exit.view.visible = isIn;
      if (!isIn) d.exit.ghost.visible = false;
      else {
        if (d.exit.view.parent !== world.layer) world.layer.addChild(d.exit.view);
        d.exit.update(t, ...world.grid.toScreen(d.exit.u, d.exit.v), depthOf(d.exit.u, d.exit.v));
        portalOccluded(d.exit);
        if (!busy && d.exit.check(hero.u, hero.v)) { const e = exitPos(d); void jump(e.cx, e.cy, [e.u, e.v]); }
      }
    }
    // łóżko woźnicy: leży, a po miksturze siedzi; pętla 4 klatek z paczki (oddech, płomień świecy: 0,6 / 0,5 / 0,6 / 0,5 s)
    const cb = world.coachBed;
    if (cb && !cb.destroyed && coachRoom()) {
      const base = sfState.coach === 2 ? 'bed_coach_sit' : 'bed_coach_lie';
      const ph = t % 2.2, k = ph < 0.6 ? 0 : ph < 1.1 ? 1 : ph < 1.7 ? 2 : 3;
      if (cb.label !== base || (cb as Sprite & { coachK?: number }).coachK !== k) {
        world.setFrame(cb, k ? base + k : base);
        cb.label = base;
        (cb as Sprite & { coachK?: number }).coachK = k;
      }
    }
    if (world.inInterior) for (const st of staff) {
      st.n.update(world.grid, at, dt, [hero.u, hero.v]);
      shoutTick(st, dt);
    }
    if (npc && world.inInterior) {
      npc.update(world.grid, at, dt, [hero.u, hero.v]);
      const dn = Math.hypot(hero.u - npc.u, hero.v - npc.v);
      if (wantShop && dn < 96) {
        wantShop = false;
        hero.path = [];
        useNpc(npc);
      }
      if (shop.open && !ellieShop && dn > 140) closeShop();
    } else if (shop.open && !ellieShop && (!market || dist(market.pos, heroG()) > 140)) closeShop();
    // handel z Ellie: zamknięcie po odejściu od sceny albo wyjściu z karczmy
    if (shop.open && ellieShop) {
      const el = staff.find((x) => x.n.name.startsWith('Ellie'))?.n;
      if (!el || Math.hypot(hero.u - el.u, hero.v - el.v) > 300) closeShop();
    }
    if (loftusWin.open && loftusNear && (world.inInterior || dist(loftusNear.pos, heroG()) > 160)) loftusWin.hide();
    if (stylistWin.open && stylistNear && dist(stylistNear.pos, heroG()) > 260) stylistWin.hide();
    if (craftWin.open && trainerNear && dist(trainerNear.pos, heroG()) > 160) { craftWin.hide(); }
    // skrzynia: otwórz po podejściu, zamknij po odejściu
    if (stashPos && !world.inInterior) {
      const C = world.size, ds = Math.hypot(world.cx * C + hero.u - stashPos[0], world.cy * C + hero.v - stashPos[1]);
      if (wantStash && ds < 56) { wantStash = false; hero.path = []; openStash(); }
      if (stashWin.open && ds > 110) closeStash();
    } else if (stashWin.open) closeStash();
    trees.update(dt);
    planters.update(dt);
    // budowle, złoża, łódź
    structs.update();
    ores.update(dt, heroG());
    forage.update(dt, heroG());
    boatTick(dt, t);
    scrollTick(dt, t);
    if (smeltT > 0) { smeltT -= dt; if (smeltT <= 0) { smeltT = 0; finishSmelt(); } }
    if ((smithWin.open || shipWin.open || siegeWin.open) && (combat.dead || world.inInterior)) { smithWin.close(); shipWin.close(); siegeWin.close(); }
    if (wantMine && !hero.path.length && !combat.dead) {
      const C = world.size, tu = wantMine.gu - world.cx * C, tv = wantMine.gv - world.cy * C;
      if (Math.hypot(hero.u - tu, hero.v - tv) < 40 && ores.isActive(wantMine)) {
        hero.faceTo(tu, tv); ores.start(wantMine, gatherSpeed(crafting.mining.lvl, ORES[0].lvl)); mineSwing = 0; mineGreen = false;
        minigame.start(crafting.mining.lvl);
        hud.float('Press SPACE when the marker is on green!', '#c8e0a0');
      }
      wantMine = null;
    }
    if (ores.mining) {
      if (combat.dead || world.inInterior) ores.cancel();
      else if (hero.path.length || combat.target != null || combat.sitting) stopMine();
      else {
        // kopanie: animacja siekiery z paczki (kilof w prototypie bez osobnych klatek)
        if (hero.chopHit) sfx.play('hit');
        mineSwing -= dt;
        if (mineSwing <= 0 && !heroActionsReady()) { mineSwing = 0.75; hero.attack(); sfx.play('hit'); }
        const dug = ores.mine(dt);
        if (dug) {
          const n = rollOre(Math.random);
          addMats('iron_ore', n);
          floaters.add(hero.sx, hero.sy - 80, `+${n} ${matName('iron_ore')}`, '#d8a070');
          craftExp('mining', 1, mineGreen);
          minigame.stop();
          sfx.play('die_skeleton');
        }
      }
    }
    promptT -= dt;
    if (promptT <= 0) {
      promptT = 0.15;
      const it = busy || combat.dead || combat.sitting || trees.chopping || ores.mining ? null : nearestInteract();
      promptLabel.visible = !!it;
      if (it) {
        const t = `[F] ${it.label}`;
        if (promptLabel.text !== t) promptLabel.text = t;
        const fl = world.indoors ? curDoor()?.it.floor ?? TOWN_FLOOR : world.inDungeon ? heroH() : world.heightGlobal(it.at[0], it.at[1]);
        const [px, py] = world.toScreenGlobalH(it.at[0], it.at[1], fl);
        promptLabel.position.set(px, hero.flying ? py - seatLift() + 62 : up.held ? py + 22 : py - 74);     // w balonie – pod koszem, z drzewem nad głową – pod nogami
        promptLabel.zIndex = hero.flying ? 2e9 : 1e7;
        if (promptLabel.parent !== world.layer) world.layer.addChild(promptLabel);
      }
    }
    hero.chopping = (!!trees.chopping || !!ores.mining) && !hero.path.length;
    // łowienie: przerywa je ruch, cios potwora, śmierć, siad i wejście do budynku (atak, czar, unik i skok – stopFishing)
    if (fishing.active && (combat.dead || combat.sitting || world.inInterior || hero.path.length || combat.hp < fishHp)) {
      fishing.cancel();
      if (!combat.dead) hud.float('You stop fishing', '#c8bca4');
    }
    if (wantFish && !hero.path.length) {
      const w = wantFish;
      if (Math.hypot(hero.u - w.at[0], hero.v - w.at[1]) < 14 && !combat.dead) startFishing(w.spot); else wantFish = null;
    }
    const lastSpot = fishing.active?.spot ?? null;
    cryptBats?.update(dt);
    const fished = fishing.update(dt);
    seaLife.update(dt, [world.cx * world.size + hero.u, world.cy * world.size + hero.v]);
    hero.fishFrame = fishing.frame();
    if (!fishing.active && !trees.chopping && !ores.mining && minigame.active) minigame.stop();
    if (minigame.update(dt, hero.sx + 36, hero.sy - 44 - seatLift())) fishing.resolve();      // minigierka minęła bez spacji – wynik bez premii          // koło obok postaci (nad nią są paski i podpowiedzi)
    if (fished != null) { craftExp('fishing', lastSpot?.lvl ?? 1, fishGreen); minigame.stop(); }
    if (fished === true) {
      const f = rollFish(lastSpot?.lvl ?? 1, invc.stats.luck, Math.random);
      invc.addMaterial(f.id);
      floaters.add(hero.sx, hero.sy - 80, `+1 ${f.name}`, '#9ad0ff');
      sfx.play('splash');
      hud.say(`You caught a ${f.name}! ${ITEMS[f.id].desc ?? ''}`);
    } else if (fished === false) floaters.add(hero.sx, hero.sy - 80, 'The fish got away', '#c8bca4');
    if (wantChop && !hero.path.length && !combat.dead) {
      const C = world.size, tu = wantChop.gu - world.cx * C, tv = wantChop.gv - world.cy * C;
      if (Math.hypot(hero.u - tu, hero.v - tv) < 36 && canUproot(char.race)) { hero.faceTo(tu, tv); up.start(wantChop, treeLevel(wantChop)); sfx.play('swing'); }
      else if (Math.hypot(hero.u - tu, hero.v - tv) < 36) { hero.faceTo(tu, tv); trees.start(wantChop, gatherSpeed(crafting.woodcutting.lvl, treeLevel(wantChop))); chopSwing = 0; chopGreen = false; minigame.start(crafting.woodcutting.lvl); hud.float('Press SPACE when the marker is on green!', '#c8e0a0'); }
      wantChop = null;
    }
    if (trees.chopping) {
      if (combat.dead || world.inInterior) trees.cancel();
      else if (hero.path.length || combat.target != null || combat.sitting) stopChop();
      else {
        // animacja siekiery z paczki (bez niej – zwykły cios); dźwięk przy uderzeniu w pień
        if (hero.chopHit) sfx.sample((['tree_chop_1', 'tree_chop_2', 'tree_chop_3'] as const)[Math.floor(Math.random() * 3)], 0.9);
        chopSwing -= dt;
        if (chopSwing <= 0 && !heroActionsReady()) { chopSwing = 0.75; hero.attack(); sfx.play('hit'); }
        const felled = trees.chop(dt);
        if (felled) {
          if (!sfx.sample('tree_fall', 1)) sfx.play('die_skeleton');
          dropLogs(felled, treeLevel(felled));
          craftExp('woodcutting', treeLevel(felled), chopGreen);
          if (lootRng() < BALANCE.lentilChance) loot.spawn([felled.gu + 6, felled.gv + 6], { gold: 0, hpPot: false, mpPot: false, item: 'lentil' });
          hud.say('The tree falls. It will grow back in a minute.');
        }
      }
    }
    if (wantBench) {
      const C = world.size, b = wantBench;
      const au = b.g[0] + b.side[0] * b.dist - world.cx * C, av = b.g[1] + b.side[1] * b.dist - world.cy * C;
      if (!hero.path.length && Math.hypot(hero.u - au, hero.v - av) < 6) {
        wantBench = null;
        combat!.sit();
        // siedzisko leży na polu nieprzechodnim (wysokość 0 w siatce) – uniesienie liczone od poziomu podłogi
        const fl = world.inInterior ? curDoor()?.it.floor ?? TOWN_FLOOR : world.grid.heightAt(hero.u, hero.v);   // ulica albo korona muru
        const su = b.g[0] + b.face[0] * b.off - world.cx * C, sv = b.g[1] + b.face[1] * b.off - world.cy * C;
        if (combat!.sitting) hero.takeSeat(su, sv, b.face[0], b.face[1], [au, av], b.h + fl - world.grid.heightAt(su, sv), b.front);
      } else if (!hero.path.length) wantBench = null;
    }
    // strażnicy i mieszkańcy mijają się (zejście w bok na tym samym poziomie terenu), nikt nikogo nie blokuje
    if (!world.inInterior) {
      const ps: Passer[] = [];
      for (const g of allGuards) if (g.c.visible) ps.push({ pos: g.pos, face: g.face, off: g.off, moving: g.moving });
      for (const f of folk.folk) if (f.c.visible) ps.push({ pos: f.pos, face: f.face, off: f.off, moving: f.fighting || !!f.walk?.moving });
      sidestep(ps, dt, (p, gu, gv) => Math.abs(world.heightGlobal(gu, gv) - world.heightGlobal(p.pos[0], p.pos[1])) < 3);
    }
    guards.update(dt);
    cityGuards?.update(dt);
    cityLife?.update(t, dt, world.inTornemia ? [heroG(), ...(others?.list ?? []).flatMap((o): [number, number][] => { const p = others!.pose(o); return p ? [[p.cx * world.size + p.u, p.cy * world.size + p.v]] : []; }), ...cityGuards!.guards.filter((g) => g.patrol).map((g): [number, number] => [g.pos[0], g.pos[1]])] : []);
    herds?.update(dt);
    folk.update(dt, [world.cx * world.size + hero.u, world.cy * world.size + hero.v]);
    fountain.update(t);
    stoneHead?.update(t);
    // muzyka wioski: w obrębie murów miasta (komórka 1,1; mur 56 tekseli od krawędzi komórki) i w budynkach
    {
      const C = world.size, m = 56;
      const inTown = world.indoors || (world.inTornemia && Math.hypot(heroG()[0] - info.tornemia!.center[0], heroG()[1] - info.tornemia!.center[1]) < info.tornemia!.radius + 40) || (world.cx === 1 && world.cy === 1 && hero.u > m && hero.v > m && hero.u < C - m && hero.v < C - m);
      const cem = info.cemetery, gu = world.cx * C + hero.u, gv = world.cy * C + hero.v;
      const inCem = !!cem && gu > cem.u0 - 120 && gu < cem.u1 + 120 && gv > cem.v0 - 120 && gv < cem.v1 + 120;
      music.setZone(world.inInterior && /^(tavern|swan|palace_2)/.test(curDoor()?.key ?? '') ? 'tavern' : inTown || world.inInterior && curDoor()?.key.startsWith('palace') ? 'town' : inCem || world.inDungeon ? 'graveyard' : 'wild');
      music.update(dt);
    }
    mobs.render(world.layer);
    others.update(dt);
    stones.update(dt);
    partyWin.update(dt);
    online?.update(dt);
    // obszar filtra w układzie świata (piksele obrazu komórki) = ekran – filtr nie liczy całego świata
    const nightK = world.inInterior ? 0 : nightAmount(world.info, world.cx * world.size + hero.u, world.cy * world.size + hero.v);
    sky.night = nightK;
    night.set(nightK,
      -stage.x / camera.zoom, -stage.y / camera.zoom, app.screen.width / camera.zoom, app.screen.height / camera.zoom);
    mist.update(nightK, t, -stage.x / camera.zoom, -stage.y / camera.zoom, app.screen.width / camera.zoom, app.screen.height / camera.zoom);
    loot.update(dt);
    // kontury potworów w pobliżu (czerwone)
    {
      const C = world.size, hp: [number, number] = [world.cx * C + hero.u, world.cy * C + hero.v];
      const near = new Set(mobs.alive().filter((m) => dist(m.pos, hp) < 360).map((m) => m.id));
      for (const [id, tg] of mobXray) if (!near.has(id) || !mobs.view(id)) { xray.remove(tg); mobXray.delete(id); }
      for (const id of near) {
        if (mobXray.has(id)) continue;
        const v = mobs.view(id), m = mobs.mobs.get(id);
        if (!v || !m || isSeaMob(m.kind)) continue;
        const tg = { view: v.c, body: v.s, frame: () => v.frame, kind: 'mob' as const, source: mobs.sheetOf(m) };
        mobXray.set(id, tg);
        xray.add(tg);
      }
    }
    xray.update();
    combat.syncHud();
    // stan tacy: odnowienia, liczby (mikstury, strzały), wyszarzenie; aktywne – siad, Tarcza magii, założona broń
    for (const k of BIND_KEYS) {
      const a = binds[k];
      if (!a) continue;
      if (a.startsWith('item:')) {
        const id = a.slice(5), on = invc.inv.eq.weapon === id;
        hud.setSlotState(k, 0, 0, undefined, !on && !invc.inv.bag.includes(id));
        hud.setSlotActive(k, on);
        continue;
      }
      const [left, cd, cnt, off] = combat.actionState(a);
      hud.setSlotState(k, left, cd, cnt, off);
      hud.setSlotActive(k, (a === 'sit' && combat.sitting) || (a === 'shield' && combat.shieldT > 0));
    }
    floaters.update(stage.x, stage.y, camera.zoom, dt);
    effects.update(dt, hero.sx, hero.sy);
    // kamera na środku postaci (nie na stopach) – przybliżenie kieruje na postać, także na ławce / krześle (uniesienie)
    if (onager.manned && onager.cat) { const [x, y] = world.toScreenGlobal(onager.cat.g[0], onager.cat.g[1]); camera.update(stage, app.screen, x, y - HERO_MID, dt); }
    else camera.update(stage, app.screen, hero.sx, hero.sy - HERO_MID - seatLift(), dt);
    // rysowanie tylko obiektów blisko ekranu (10× na sekundę – kamera nie ucieka dalej niż margines)
    cullT -= dt;
    if (cullT <= 0 || world.cullDirty) {
      cullT = 0.1;
      const z = camera.zoom;
      world.cull(-stage.x / z, -stage.y / z, (app.screen.width - stage.x) / z, (app.screen.height - stage.y) / z);
    }
    // niebo (widać je tylko za krawędzią świata): migotanie gwiazd 10× na sekundę – bez przebudowy grafiki co klatkę
    // tło za krawędzią świata: mgła (co klatkę – paralaksa z kamerą); noc Przesmyku przyciemnia i ją
    sky.view.visible = !world.inDungeon;                          // podziemia: za ścianami czerń (kolor tła), bez gwiazd
    app.renderer.background.color = world.inDungeon ? 0x0a0a0e : 0x06081a;
    sky.fog = !world.inInterior;                                  // we wnętrzach jak dawniej – ciemne niebo
    skyT -= dt;
    if (!world.inInterior || skyT <= 0) {                           // gwiazdy (wnętrza) – 10 razy na sekundę, mgła co klatkę
      skyT = 0.1;
      sky.resize(app.screen.width, app.screen.height);
      sky.update(t, stage.x, stage.y, camera.zoom);
    }
    mapWin.update(dt);
    minimap.update(dt, () => {
      const G = world.grid, [x0, y0] = G.toScreenAt(hero.u, hero.v, 0), [xn, yn] = G.toScreenAt(hero.u, hero.v - 256, 0), [xe, ye] = G.toScreenAt(hero.u + 256, hero.v, 0);
      const markers: MinimapFrame['markers'] = [];
      for (const f of folk.folk) if (f.c.visible) markers.push({ kind: 'npc', x: f.c.x, y: f.c.y });
      for (const g of allGuards) if (g.c.visible) markers.push({ kind: 'party', x: g.c.x, y: g.c.y });
      for (const o of others.list) if (o.c.visible) markers.push({ kind: 'party', x: o.c.x, y: o.c.y });
      if (npc) markers.push({ kind: 'npc', x: npc.view.x, y: npc.view.y });
      if (!world.inInterior) for (const q of entries()) for (const p of q.spots) { const g = worldSpot(p), [x, y] = G.toScreenAt(g[0] - world.cx * world.size, g[1] - world.cy * world.size, 48); if (Math.hypot(x - hero.sx, y - hero.sy) < 2200) markers.push({ kind: 'quest', x, y }); }
      for (const id of mobs.mobs.keys()) { const v = mobs.view(id); if (v?.c.visible) markers.push({ kind: 'enemy', x: v.c.x, y: v.c.y }); }
      return {
        zone: world.name, tileX: Math.floor(((world.inInterior ? 0 : world.cx) * world.size + hero.u) / 32), tileY: Math.floor(((world.inInterior ? 0 : world.cy) * world.size + hero.v) / 32),
        heroX: hero.sx, heroY: hero.sy, dir: hero.dir, flip: hero.flip,
        north: [xn - x0, yn - y0], east: [xe - x0, ye - y0], ground: world.groundImages(), markers,
      };
    });
    hud.update(stage.x + hero.sx * camera.zoom, stage.y + (hero.sy - (seatLift() ? SIT_BARS : 78) - seatLift() - hero.rideLift + (hero.swimming ? 48 : 0)) * camera.zoom, camera.zoom, dt);
  });
}

main().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend', `<pre class="fatal">The game failed to start:\n${String(err)}</pre>`);
});
