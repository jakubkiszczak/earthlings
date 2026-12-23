// Umiejętności klas i ich miejsca w drzewku – odbicie arkusza autora „Rasy, klasy, umiejętności” (zakładki „Umiejętności”
// i „Drzewko”). Liczby: BALANCE.skills (i starsze sekcje firebolt, quake, heal, bless, rotatoro). Dopisanie umiejętności:
// wpis w SKILL_DEFS, wiersz w SKILL_TREES, liczby w balance.ts i działanie w src/game/combat.ts albo src/game/newskills.ts.
import { BALANCE } from './balance';
import type { ClassId, Race } from '../logic/character';

export type SkillId = 'power' | 'knockdown' | 'whirl' | 'rotatoro' | 'chain' | 'flurry'
  | 'double' | 'push' | 'shower' | 'paralyse' | 'pierce' | 'camouflage'
  | 'firebolt' | 'shield' | 'quake' | 'firewall' | 'waterwalk' | 'icearrow' | 'meteor'
  | 'heal' | 'bless' | 'shadowblade' | 'darkshield' | 'curse'
  | 'slow' | 'chainlight' | 'icenova' | 'fireball' | 'gale' | 'implosion' | 'portal' | 'earthelem' | 'waterelem' | 'fireelem' | 'airelem'
  | 'headshot';
/** umiejętność działająca sama (bez klawisza) */
export type PassiveId = 'parry' | 'horseman';
export const PASSIVES: readonly PassiveId[] = ['parry', 'horseman'];
export type NodeId = SkillId | PassiveId;
export interface SkillDef { id: SkillId; name: string; mana: number; cd: number; desc: string }

const S = BALANCE.skills, T = 32;
const tiles = (px: number) => { const n = Math.round((px / T) * 10) / 10; return `${n} ${n === 1 ? 'tile' : 'tiles'}`; };
const pc = (x: number) => `${Math.round(x * 100)}%`;
const d = (id: SkillId, name: string, mana: number, cd: number, desc: string): SkillDef => ({ id, name, mana, cd, desc });

export const SKILL_DEFS: Record<SkillId, SkillDef> = {
  power: d('power', 'Power Strike', S.power.mana, S.power.cooldown, 'A blow that deals double damage, split between up to 3 monsters next to you.'),
  knockdown: d('knockdown', 'Knockdown', S.knockdown.mana, S.knockdown.cooldown, `Knocks the target down for ${S.knockdown.stun} s.`),
  whirl: d('whirl', 'Whirling Attack', S.whirl.mana, S.whirl.cooldown, `Spin three times with your weapon: every turn deals ${pc(S.whirl.mult)} damage to every monster within ${tiles(S.whirl.radius)}. You stand still while spinning.`),
  rotatoro: d('rotatoro', 'Rotatoro', BALANCE.rotatoro.mana, BALANCE.rotatoro.cooldown, `Spin three times with your axe: every turn deals ${pc(BALANCE.rotatoro.mult)} damage to every monster within ${tiles(BALANCE.rotatoro.radius)} of you. You stand still while spinning.`),
  chain: d('chain', 'Chain Throw', S.chain.mana, S.chain.cooldown, `Throw a chain at the monster closest to the cursor line (up to ${tiles(S.chain.range)}), drag it to you and stun it with the hilt for ${S.chain.stun} s: ${S.chain.dmg} damage. Does not move heavy monsters such as golems.`),
  flurry: d('flurry', 'Beautiful Combo', S.flurry.mana, S.flurry.cooldown, `Fall into a trance of cuts – left, right, from above, thrust, spin – until you move, use it again or run out of mana (${S.flurry.manaPerMin} mana per minute). Every cut deals weapon damage + Strength. You cannot drink potions meanwhile.`),
  double: d('double', 'Double Shot', S.double.mana, S.double.cooldown, 'Two arrows at once (uses 2 arrows).'),
  push: d('push', 'Repelling Arrow', S.push.mana, S.push.cooldown, `Knocks the target back ${BALANCE.knockback.tiles} tiles (+1 for every ${BALANCE.knockback.perDex} Dexterity above ${BALANCE.knockback.fromDex}).`),
  shower: d('shower', 'Arrow Shower', S.shower.mana, S.shower.cooldown, `Shoot a volley into the sky. It falls on 3 × 3 tiles under the cursor: ${pc(S.shower.mult)} damage to every monster there (uses ${S.shower.arrows} arrows). Dexterity shortens the cooldown.`),
  paralyse: d('paralyse', 'Paralysing Arrow', S.paralyse.mana, S.paralyse.cooldown, `A slow ball of lightning. It deals no damage, but the target cannot move for ${S.paralyse.root} s – it can still attack anything within its reach.`),
  pierce: d('pierce', 'Piercing Arrow', S.pierce.mana, S.pierce.cooldown, 'An arrow that flies through every monster in line: 100% damage to each of them.'),
  camouflage: d('camouflage', 'Camouflage', S.camouflage.mana, S.camouflage.cooldown, `Turn into a piece of the landscape (${S.camouflage.manaPerSec} mana per second). Monsters cannot see you, but you cannot walk or jump; use it again to move. Any other skill or attack breaks it, potions do not.`),
  firebolt: d('firebolt', 'Firebolt', BALANCE.firebolt.mana, BALANCE.firebolt.cooldown, `Cast for ${BALANCE.firebolt.castTime} s (every 10 Dexterity above 10 makes it ${BALANCE.castDex.perTen} s shorter). Falls on the enemy you click: ${BALANCE.firebolt.intMul} × Intelligence damage + ${pc(BALANCE.firebolt.fireBonus)} fire damage, then burns for ${BALANCE.firebolt.burnTime} s (a third of your Intelligence per second).`),
  shield: d('shield', 'Magic Shield', S.shield.mana, S.shield.cooldown, 'Absorbs 50% of the damage you take for 30 s.'),
  quake: d('quake', 'Earthquake', BALANCE.quake.mana, BALANCE.quake.cooldown, `Cast for ${BALANCE.quake.castTime} s: the ground shakes ${tiles(BALANCE.quake.radius)} around you – ${BALANCE.quake.dmg} earth damage to every monster; small ones that walk (wolves, zombies, skeletons) fall down for ${BALANCE.quake.stun} s.`),
  firewall: d('firewall', 'Firewall', S.firewall.mana, S.firewall.cooldown, `Cast for ${S.firewall.cast} s: a wall of fire, 1 × 3 tiles, appears under the cursor for ${S.firewall.time} s (longer with Intelligence above ${S.firewall.fromInt}). Monsters that touch it are burned and thrown back 1 tile.`),
  waterwalk: d('waterwalk', 'Walk on Water', S.waterwalk.mana, S.waterwalk.cooldown, `Walk on water as if it were land – you can fight and cast there. Uses ${S.waterwalk.manaPerMin} mana per minute while you are on water. Use it again to stop.`),
  icearrow: d('icearrow', 'Ice Arrow', S.icearrow.mana, S.icearrow.cooldown, `Cast for ${S.icearrow.cast} s: a bolt of ice hits the monster closest to the cursor line for weapon damage + half your Intelligence and freezes it for ${S.icearrow.freeze} s (less if it resists water).`),
  meteor: d('meteor', 'Meteor', S.meteor.mana, S.meteor.cooldown, `Cast for ${S.meteor.cast} s (Dexterity shortens it, down to ${S.meteor.castMin} s): a meteor falls under the cursor for ${S.meteor.mult} × weapon damage + a quarter of your Intelligence and sets the target on fire. Shards fly ${tiles(S.meteor.radius)} around and small monsters fall down for ${S.meteor.stun} s.`),
  heal: d('heal', 'Heal', BALANCE.heal.mana, BALANCE.heal.cooldown, `Heals you (${BALANCE.heal.base} health, +${BALANCE.heal.perInt * 100}% for every point of Intelligence above ${BALANCE.heal.fromInt}). Cast on an undead monster under the cursor (skeleton, zombie, wraith, vampire), it deals that much damage instead. Living monsters are never healed.`),
  bless: d('bless', 'Blessing of Strength', BALANCE.bless.mana, BALANCE.bless.cooldown, `+${pc(BALANCE.bless.pct)} Strength for ${BALANCE.bless.time} s.`),
  shadowblade: d('shadowblade', 'Shadow Blade', S.shadowblade.mana, S.shadowblade.cooldown, `A sweep of a blade wrapped in shadow: ${pc(S.shadowblade.mult)} damage + ${S.shadowblade.strBonus} for every ${S.shadowblade.strStep} Strength. The victim is ${pc(S.shadowblade.weak)} weaker against dark magic for ${S.shadowblade.weakTime} s.`),
  darkshield: d('darkshield', 'Dark Shield', S.darkshield.mana, S.darkshield.cooldown, `Cast for ${S.darkshield.cast} s: a shadowy aura surrounds you for ${S.darkshield.time} s. Each blow has a ${pc(S.darkshield.chance)} chance to heal you for ${pc(S.darkshield.heal)} of its damage instead of hurting you.`),
  slow: d('slow', 'Slow', S.slow.mana, S.slow.cooldown, `The ground under the monster closest to the cursor turns to quicksand: it moves, attacks and dodges ${pc(S.slow.cut)} slower for ${S.slow.time} s (+${S.slow.rank} s per rank). At rank ${S.slow.areaRank} it slows every monster in 4 × 4 tiles under the cursor.`),
  chainlight: d('chainlight', 'Chain Lightning', S.chainlight.mana, S.chainlight.cooldown, `Pick a monster, then cast for ${S.chainlight.cast} s (Dexterity above ${S.chainlight.atDex} shortens it): lightning strikes it for ${pc(S.chainlight.mult)} weapon damage + half your Intelligence and jumps to the ${S.chainlight.fall.length - 1} monsters closest to you, each hit weaker (${S.chainlight.fall.slice(1).map(pc).join(', ')}).`),
  icenova: d('icenova', 'Ice Nova', S.icenova.mana, S.icenova.cooldown, `A ring of ice bursts from you to ${tiles(S.icenova.radius)}: ${pc(S.icenova.mult)} weapon damage + a third of your Intelligence to every monster it reaches, and freezes them for ${S.icenova.freeze} s.`),
  fireball: d('fireball', 'Fireball', S.fireball.mana, S.fireball.cooldown, `Cast for ${S.fireball.cast} s (Dexterity above ${S.fireball.atDex} shortens it): a big ball of fire rolls ${tiles(S.fireball.dist)} towards the cursor in a ${tiles(S.fireball.half * 2)} wide path – ${pc(S.fireball.mult)} weapon damage + half your Intelligence – and sets every monster it touches on fire.`),
  gale: d('gale', 'Mighty Gale', S.gale.mana, S.gale.cooldown, `Cast for ${S.gale.cast} s: a gale blows towards the cursor and throws monsters in its way ${tiles(S.gale.push)} back.`),
  implosion: d('implosion', 'Implosion', S.implosion.mana, S.implosion.cooldown, `Pick a monster and cast for ${S.implosion.cast} s: earth energy gathers into a small orb on it and bursts – ${pc(S.implosion.mult)} weapon damage + ${S.implosion.intMul} × Intelligence earth damage.`),
  portal: d('portal', 'Portal', S.portal.mana, S.portal.cooldown, `Cast for ${S.portal.cast} s: a blue portal to the nearest town opens next to you for ${S.portal.time} s. Step into it to travel – then it closes.`),
  ...Object.fromEntries((['earth', 'water', 'fire', 'air'] as const).map((k) => {
    const E = BALANCE.elementals, e = E[k], id = `${k}elem` as SkillId;
    const extra = k === 'water' ? ` Once every ${E.water.healEvery} s it heals you for ${E.water.heal} health and ${E.water.mana} mana.`
      : k === 'fire' ? ` Its fireballs hit up to ${E.fire.targets} monsters at once.` : k === 'air' ? ` While it lives you move and dodge ${pc(E.air.buff)} better.` : '';
    const name = { earth: 'Earth', water: 'Water', fire: 'Fire', air: 'Air' }[k];
    return [id, d(id, `Summon ${name} Elemental`, E.mana, E.cooldown, `Cast for ${E.cast} s: a ${name.toLowerCase()} elemental rises beside you for ${Math.round(e.life / 60 * 10) / 10} min – ${e.hp} health, ${e.def} armor, ${e.dmg} damage every ${e.every} s. You can have one elemental at a time – summoning another one ends the previous. It follows you, attacks monsters near you and draws their blows.${extra} Every rank above the first: +${pc(E.perRank)} to all of that.`)];
  })) as Record<'earthelem' | 'waterelem' | 'fireelem' | 'airelem', SkillDef>,
  headshot: d('headshot', 'Headshot', S.headshot.mana, S.headshot.cooldown, `Draw slowly and aim for ${S.headshot.cast} s at the monster closest to the cursor. ${pc(S.headshot.chance)} chance to hit (+${pc(S.headshot.perTen)} for every 10 Dexterity above ${S.headshot.fromDex}); a hit deals ${pc(S.headshot.mult)} damage.`),
  curse: d('curse', 'Curse', S.curse.mana, S.curse.cooldown, `Cast for ${S.curse.cast} s: the armor, damage and resistances of the monster closest to the cursor line drop by ${pc(S.curse.cut)} for ${S.curse.time} s.`),
};

/** czary rzucane na cel wskazany okrągłym kursorem (jak Leczenie): najpierw klawisz, potem kliknięcie – w przeciwnika
 *  albo ('point') także w miejsce na ziemi */
export const AIMED: Partial<Record<SkillId, 'enemy' | 'point'>> = {
  firebolt: 'enemy', slow: 'enemy', icearrow: 'enemy', chainlight: 'enemy', implosion: 'enemy', curse: 'enemy',
  fireball: 'point', meteor: 'point', firewall: 'point', gale: 'point',
};

// ------------------------------------------------------------------ drzewko
/** progi poziomów – wiersze drzewka od góry */
export const TIER_LEVELS = [1, 5, 10, 20, 30, 40, 50, 65, 80, 95] as const;
export const BRANCHES = 4;

export interface TreeNode {
  id: NodeId;
  /** wiersz (indeks TIER_LEVELS), gałąź 0–3 i miejsce w gałęzi 0–1 */
  row: number; branch: number; place: 0 | 1;
  /** wymagany poziom postaci (domyślnie próg wiersza; arkusz może podać inny) */
  level: number;
  /** umiejętności potrzebne wcześniej, z rangą */
  needs: { id: NodeId; rank: number }[];
  /** umiejętność startowa: ranga 1 od początku, za darmo */
  start?: boolean;
  /** co daje każda ranga ponad pierwszą */
  perRank: string;
  /** w arkuszu jest tylko nazwa – jeszcze nie do nauki */
  soon?: boolean;
  /** tylko ta rasa / wszystkie oprócz tej */
  only?: Race; not?: Race;
}
interface Opt { level?: number; needs?: [NodeId, number?][]; start?: boolean; soon?: boolean; only?: Race; not?: Race }
const n = (id: NodeId, row: number, branch: number, place: 0 | 1, perRank: string, o: Opt = {}): TreeNode =>
  ({ id, row, branch, place, perRank, level: o.level ?? TIER_LEVELS[row], needs: (o.needs ?? []).map(([k, rank = 1]) => ({ id: k, rank })), start: o.start, soon: o.soon, only: o.only, not: o.not });
const plusDmg = (x: number) => `+${pc(x)} damage`;
const ELEM = `+${pc(BALANCE.elementals.perRank)} to all stats and life`;

/** walka z siodła: wojownik, paladyn, mroczny rycerz */
const RIDER = (branch: number) => n('horseman', 3, branch, 0, `${BALANCE.mount.dmg.map((x) => pc(x)).join(' / ')} damage`, { level: BALANCE.mount.level });
export const SKILL_TREES: Record<ClassId, { branches: string[]; nodes: TreeNode[] }> = {
  warrior: { branches: ['Weapon Mastery', 'Defense', 'Battle Tactics', ''], nodes: [
    n('power', 0, 0, 0, plusDmg(S.power.rank), { start: true }),
    n('whirl', 0, 0, 1, plusDmg(S.whirl.rank), { not: 'minotaur' }),
    n('flurry', 1, 0, 0, plusDmg(S.flurry.rank), { needs: [['power']] }),
    n('rotatoro', 2, 0, 1, plusDmg(S.whirl.rank), { needs: [['power', 3]], only: 'minotaur' }),
    n('parry', 0, 1, 0, `+${S.parry.rank}% chance to block`, { not: 'minotaur' }),
    n('knockdown', 1, 1, 0, `+${S.knockdown.rank} s of stun`, { level: 1, needs: [['parry']], not: 'minotaur' }),
    n('knockdown', 1, 1, 0, `+${S.knockdown.rank} s of stun`, { level: 1, only: 'minotaur' }),
    n('chain', 2, 2, 0, plusDmg(S.chain.rank)),
    RIDER(2),
  ] },
  hunter: { branches: ['Marksmanship', 'Control', 'Survival', ''], nodes: [
    n('double', 0, 0, 0, plusDmg(S.double.rank), { start: true }),
    n('shower', 1, 0, 0, plusDmg(S.shower.rank), { level: 8, needs: [['double']] }),
    n('pierce', 3, 0, 0, plusDmg(S.pierce.rank), { level: 25, needs: [['shower']] }),
    n('headshot', 4, 0, 0, `+${pc(S.headshot.rank)} chance`, { level: 30, needs: [['pierce']] }),
    n('push', 1, 1, 0, '+1 tile', { level: 6 }),
    n('paralyse', 3, 1, 0, `+${S.paralyse.rank} s of paralysis`, { needs: [['push']] }),
    n('camouflage', 3, 2, 0, `−${S.camouflage.rank} mana per second`, { level: 25 }),
  ] },
  wizard: { branches: ['Fire', 'Earth', 'Water', 'Air'], nodes: [
    n('firebolt', 0, 0, 0, plusDmg(S.firebolt.rank), { start: true }),
    n('firewall', 2, 0, 0, plusDmg(S.firewall.rank), { level: 18, needs: [['firebolt']] }),
    n('fireball', 2, 0, 1, plusDmg(S.fireball.rank), { level: 15, needs: [['firebolt']] }),
    n('meteor', 5, 0, 0, plusDmg(S.meteor.rank), { level: 45, needs: [['firewall']] }),
    n('fireelem', 6, 0, 0, ELEM, { level: 50, needs: [['meteor']] }),
    n('quake', 1, 1, 0, `+${S.quake.rank} damage`, { level: 1 }),
    n('slow', 2, 1, 0, `+${S.slow.rank} s (rank ${S.slow.areaRank}: area)`, { level: 5, needs: [['quake']] }),
    n('earthelem', 6, 1, 0, ELEM, { level: 50, needs: [['slow']] }),
    n('implosion', 8, 1, 0, plusDmg(S.implosion.rank), { level: 80, needs: [['earthelem']] }),
    n('shield', 1, 2, 0, `+${pc(S.shield.rank)} absorbed`, { level: 1 }),
    n('waterwalk', 4, 2, 0, `−${pc(S.waterwalk.rank)} mana on water`, { needs: [['shield']] }),
    n('icearrow', 4, 2, 1, plusDmg(S.icearrow.rank), { level: 36, needs: [['shield']] }),
    n('icenova', 5, 2, 0, plusDmg(S.icenova.rank), { level: 32, needs: [['shield']] }),
    n('waterelem', 6, 2, 0, ELEM, { level: 50, needs: [['icenova']] }),
    n('portal', 4, 3, 0, 'opens faster', { level: 30 }),
    n('chainlight', 4, 3, 1, plusDmg(S.chainlight.rank), { level: 35 }),
    n('gale', 6, 3, 0, `+${S.gale.rank / 32} tile`, { level: 50, needs: [['chainlight']] }),
    n('airelem', 6, 3, 1, ELEM, { level: 50, needs: [['chainlight']] }),
  ] },
  healer: { branches: ['Holy Light', 'Blessings', '', ''], nodes: [
    n('heal', 0, 0, 0, `+${pc(S.heal.rank)} healing`, { start: true }),
    n('bless', 1, 1, 0, `+${pc(S.bless.rank)} Strength`, { level: 1 }),
  ] },
  darkknight: { branches: ['Shadow Blade', 'Dark Protection', 'Curses', ''], nodes: [
    n('shadowblade', 0, 0, 0, plusDmg(S.shadowblade.rank), { start: true }),
    n('darkshield', 1, 1, 0, `+${pc(S.darkshield.rank)} chance`),
    n('curse', 1, 2, 0, `+${S.curse.rank} s`, { level: 6 }),
    RIDER(1),
  ] },
  paladin: { branches: ['Horsemanship', '', '', ''], nodes: [RIDER(0)] },
  // nowe klasy: umiejętności z arkusza autora – do uzupełnienia (na razie atak podstawowy i ruch specjalny klasy z KIT)
  ...Object.fromEntries((['shaman', 'champion', 'bard', 'assassin', 'necromancer', 'druid', 'halfgiant'] as const).map((c) => [c, { branches: ['', '', '', ''], nodes: [] }])),
} as Record<ClassId, { branches: string[]; nodes: TreeNode[] }>;
/** drzewko postaci: wiersze klasy pasujące do rasy */
export const treeOf = (cls: ClassId, race: Race = 'human'): TreeNode[] =>
  SKILL_TREES[cls].nodes.filter((x) => (!x.only || x.only === race) && x.not !== race);

/** nazwa i opis węzła (także pasywnych i zapowiedzianych) */
export function nodeInfo(id: NodeId): { name: string; desc: string; passive?: boolean; mana?: number; cd?: number } {
  if (id === 'parry') return { name: 'Parry', passive: true, desc: `Passive: you block an attack or an arrow (not magic) with your weapon. Chance ${BALANCE.parry.base}% + ${BALANCE.parry.perTen}% per 10 Dexterity, once every ${BALANCE.parry.cooldown} s.` };
  if (id === 'horseman') return { name: 'Mounted Combat', passive: true, desc: `Passive: you can attack and use your skills from the saddle. Your blows deal ${BALANCE.mount.dmg.map((x) => pc(x)).join(' / ')} of their damage at ranks 1–${BALANCE.mount.dmg.length}. Without it you have to dismount to fight.` };
  return SKILL_DEFS[id];
}
