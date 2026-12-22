// Ekwipunek gracza w grze: przedmioty, mikstury, złoto, punkty atrybutów → statystyki i widok panelu.
import { ATTR_MAX, CLASSES, kitOf, RACES, addAttrs, baseAttributes, type AttrId, type Attributes, type ClassId, type Race } from '../logic/character';
import {
  ITEMS, MATERIALS, POTION_PCT, isAle, isFood, isSuperPotion, isFlyingPowder, isTownScroll, RARITY_COLOR, SLOTS, SLOT_NAMES, addToBag, computeStats, describe, equipFromBag, equipError, sanitizeInventory, unequip,
  type Inventory, type MaterialId, type Slot, type Stats,
} from '../logic/items';
import { TILE, meleeReach, bowRange, staffRange, damageRange, hpRegen, critChance, attackInterval, hitChance, boltInterval, raceResist, typicalAgi, typicalDex } from '../logic/combat';
import type { InvCell, InvView } from '../types';
import { itemIcon } from '../ui/icons';

/** miejsca panelu HUD ↔ miejsca ekwipunku */
export const PANEL: Record<Slot, string> = { weapon: 'sword', shield: 'shield', helm: 'helm', armor: 'chest', legs: 'cape', gloves: 'gloves', boots: 'boots', ring: 'ring', ring2: 'ring2', amulet: 'amulet' };

export interface InvOwner { race: Race; cls: ClassId; alloc: Attributes; level: number; points: number; gold: number; inv?: unknown }

export class InventoryController {
  inv: Inventory;
  alloc: Attributes;
  points: number;
  gold: number;
  stats!: Stats;
  /** wywoływane po każdej zmianie statystyk lub wyglądu */
  onChange: (gearChanged: boolean) => void = () => undefined;
  onMessage: (msg: string) => void = () => undefined;

  constructor(private readonly o: InvOwner, private readonly icons: Record<string, string>, public level: () => number) {
    this.inv = sanitizeInventory(o.inv, o.cls, o.race);
    this.alloc = { ...o.alloc };
    this.points = o.points;
    this.gold = o.gold;
    this.recompute();
  }

  get cls() { return this.o.cls; }
  /** czasowa premia do atrybutów (zjedzona ryba: +3 Siły, +3 Witalności) */
  bonus: Partial<Attributes> = {};
  /** czasowa zmiana uniku w punktach procentowych (ale: −20) */
  dodgeMod = 0;
  get baseAttrs(): Attributes {
    const a = addAttrs(baseAttributes(this.o.race, this.o.cls), this.alloc);
    for (const k of Object.keys(this.bonus) as AttrId[]) a[k] = Math.max(Math.min(a[k], 1), a[k] + (this.bonus[k] ?? 0));     // kara (ale) nie schodzi poniżej 1
    return a;
  }

  recompute() { this.stats = computeStats(this.baseAttrs, this.inv, this.cls, this.level()); }

  /** poziomy widocznych elementów ekwipunku (do wyglądu postaci) */
  gear() {
    const t = (s: Slot) => (this.inv.eq[s] ? ITEMS[this.inv.eq[s]!].tier : 0);
    const inv = this.inv;
    return { weapon: t('weapon'), shield: t('shield'), armor: t('armor'), legs: t('legs'), helm: t('helm'), boots: t('boots'), gloves: !inv.eq.gloves ? 0 : ITEMS[inv.eq.gloves].race === 'minotaur' ? ITEMS[inv.eq.gloves].tier : 1, wkind: !inv.eq.weapon ? undefined : ITEMS[inv.eq.weapon].staff ? 'staff' as const : ITEMS[inv.eq.weapon].blunt ? 'mace' as const : ITEMS[inv.eq.weapon].bow ? 'bow' as const : 'sword' as const };
  }

  addItem(id: string): boolean {
    if (!addToBag(this.inv, id)) { this.onMessage('Your backpack is full.'); return false; }
    this.onChange(false);
    return true;
  }

  addMaterial(id: MaterialId) { this.inv.mats[id]++; this.onChange(false); }

  /** zjedzenie jednej sztuki jedzenia z licznika; false – brak */
  takeFood(id: MaterialId): boolean {
    if (!isFood(id) || !(this.inv.mats[id] > 0)) return false;
    this.inv.mats[id]--;
    this.onChange(false);
    return true;
  }

  addPotion(kind: 'hp' | 'mp') { if (kind === 'hp') this.inv.hpPot++; else this.inv.mpPot++; this.onChange(false); }

  /** wypicie mikstury: zwraca ile przywraca (15% maksimum) albo 0 */
  drink(kind: 'hp' | 'mp'): number {
    if (kind === 'hp' ? this.inv.hpPot <= 0 : this.inv.mpPot <= 0) return 0;
    if (kind === 'hp') this.inv.hpPot--; else this.inv.mpPot--;
    this.onChange(false);
    return Math.round((kind === 'hp' ? this.stats.hpMax : this.stats.manaMax) * POTION_PCT);
  }

  click(kind: 'eq' | 'bag', key: string | number) {
    let err: string | null = null;
    if (kind === 'bag') {
      const i = key as number;
      if (!this.inv.bag[i]) return;
      err = equipFromBag(this.inv, i, this.level(), this.cls, this.o.race);
    } else {
      const slot = (Object.keys(PANEL) as Slot[]).find((s) => PANEL[s] === key);
      if (!slot || !this.inv.eq[slot]) return;
      err = unequip(this.inv, slot);
    }
    if (err) { this.onMessage(err); return; }
    this.recompute();
    this.onChange(true);
  }

  /** czy atrybut można jeszcze podnieść punktami (limit bez przedmiotów i posiłków) */
  canRaise(attr: AttrId) { return baseAttributes(this.o.race, this.o.cls)[attr] + this.alloc[attr] < ATTR_MAX; }

  addPoint(attr: string) {
    if (this.points <= 0 || !(attr in this.alloc)) return;
    if (!this.canRaise(attr as AttrId)) { this.onMessage(`An attribute can reach ${ATTR_MAX} with points. Items can raise it further.`); return; }
    this.points--;
    this.alloc = { ...this.alloc, [attr]: this.alloc[attr as AttrId] + 1 };
    this.recompute();
    this.onChange(false);
  }

  private cell(id: string | null): InvCell | null {
    if (!id) return null;
    const d = ITEMS[id];
    const usable = !equipError(d, this.level(), this.cls, this.o.race);
    const tab = d.slot === 'weapon' || d.slot === 'shield' ? 'weapons' : ['helm', 'armor', 'legs', 'gloves', 'boots'].includes(d.slot) ? 'armor' : 'other';
    const hint = d.slot === 'tool' ? 'Used from the backpack' : 'Click to equip';
    return { icon: itemIcon(id, this.icons), color: RARITY_COLOR(d), tip: describe(d, this.level(), this.cls, this.o.race) + `<br><span class="t-dim">${hint}</span>`, dim: !usable && d.slot !== 'tool', tab };
  }

  view(): InvView {
    const eq: Record<string, InvCell | null> = {}, eqNames: Record<string, string> = {};
    for (const s of SLOTS) {
      const c = this.cell(this.inv.eq[s]);
      if (c) c.tip = c.tip.replace('Click to equip', 'Click to unequip');
      eq[PANEL[s]] = c;
      eqNames[PANEL[s]] = SLOT_NAMES[s];
    }
    const bag = this.inv.bag.map((id) => this.cell(id));
    const st = this.stats, a = st.attrs;
    const [dmin, dmax] = damageRange(this.cls, a, st.weapon);
    // stosy: mikstury i materiały (liczniki)
    const stacks: InvView['stacks'] = [];
    const pot = (key: 'hp' | 'mp', n: number) => {
      if (n > 0) stacks.push({ key: `pot:${key}`, count: n, icon: this.icons[key === 'hp' ? 'icon_hp' : 'icon_mp'], color: key === 'hp' ? '#ff8a8a' : '#8ab0ff', tab: 'potions',
        tip: `<b style="color:${key === 'hp' ? '#ff8a8a' : '#8ab0ff'}">${key === 'hp' ? 'Health Potion' : 'Mana Potion'}</b> ×${n}<br><span class="t-dim">Restores 15% ${key === 'hp' ? 'health' : 'mana'} (${key === 'hp' ? 'Q' : 'E'}).</span>` });
    };
    pot('hp', this.inv.hpPot); pot('mp', this.inv.mpPot);
    for (const m of MATERIALS) {
      const n = this.inv.mats[m];
      if (n > 0) stacks.push({ key: `mat:${m}`, count: n, icon: itemIcon(m, this.icons), color: '#d8c8a8', tab: isFood(m) ? 'potions' : 'other',
        tip: describe(ITEMS[m], this.level(), this.cls, this.o.race).replace('</b>', `</b> ×${n}`) + (isFood(m) ? `<br><span class="t-dim">Click to ${isSuperPotion(m) || isAle(m) ? 'drink' : 'eat'}</span>` : isTownScroll(m) ? '<br><span class="t-dim">Click to read</span>' : isFlyingPowder(m) ? '<br><span class="t-dim">Click to use</span>' : '') });
    }
    const stats: InvView['stats'] = {
      attrs: { ...a }, dmg: [dmin, dmax], armor: st.armor, range: Math.round(((kitOf(this.cls) === 'hunter' && st.bow ? bowRange(a.dex) : kitOf(this.cls) === 'wizard' && st.staff ? staffRange(a.ene) : meleeReach(st.weapon) - 2) / TILE) * 10) / 10,
      speed: Math.round(st.speed * 100), dodge: Math.max(0, Math.round(100 - hitChance(typicalDex(this.level()), a.agi) + this.dodgeMod)), hit: Math.round(hitChance(a.dex, typicalAgi(this.level()))), luck: st.luck, crit: critChance(st.luck),
      aspd: Math.round(100 / (kitOf(this.cls) === 'wizard' && st.staff ? boltInterval(a.dex) : attackInterval(a.agi))) / 100,
      resist: raceResist(this.o.race), hpMax: st.hpMax, manaMax: st.manaMax,
      hpRegen: Math.round(hpRegen(a.vit) * 60), manaRegen: Math.round(st.manaRegen * 60), race: RACES[this.o.race].name, cls: CLASSES[this.o.cls].name,
    };
    return { eq, eqNames, bag, stacks, stats, gold: this.gold, points: this.points };
  }
}
