// Okno umiejętności rzemieślniczych (K): zakładki rzemiosł (łowienie, ścinanie, górnictwo, kowalstwo, szkutnictwo) – poziom,
// pasek postępu PD do następnego poziomu, drzewko 10 poziomów (co odblokowuje każdy). U trenera to samo okno z kolumną
// każdego rzemiosła, którego uczy, przyciskiem nauki i (kapitan Borro) przyciskiem handlu.
import './shop.css';
import { CRAFT_EXP, CRAFT_MAX, CRAFT_NAMES, CRAFT_TRAINER, CRAFTS, canTrain, craftProgress, gatherSpeed, tierText, trainFee, type CraftId, type Crafting } from '../logic/crafting';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const fmt = (n: number) => n.toLocaleString('en-US');

/** zasady w skrócie (logic/fishing.ts, minigierka) */
const INFO: Record<CraftId, string> = {
  fishing: 'A spot holds fish of its level and all lower ones – the higher the level and the price, the rarer the fish. Luck: more bites and rarer fish. Green in the minigame: twice as fast and +10% catch chance.',
  woodcutting: 'The tree decides the wood. Green in the minigame: the tree falls twice as fast. Every level above the tree\'s level makes chopping faster.',
  mining: 'Iron ore deposits lie around Stilden. A deposit gives 1–3 ores and crumbles; a new one appears elsewhere. Green in the minigame: twice as fast. 4 ores smelt into 1 iron bar at the forge hearth. Every level above the deposit\'s level makes mining faster.',
  smithing: 'At the anvil: strike the hot iron when the slider is in the zone. Gold = perfect, green = good. Keep the heat up (R reheats). The quality of the work decides the result.',
  shipbuilding: 'Boats are built at the port shipyard: ribs, planking, tar and launch. The build always succeeds – skill decides how sturdy the boat is.',
  siegecraft: 'Siege engines are built at the workshop in the north-west corner of Stilden: the frame, the torsion ropes and a test shot. The build always succeeds – skill decides how sturdy the machine is.',
};
/** ścinanie i górnictwo: o ile szybciej na obecnym poziomie (gatherSpeed) */
function speedNow(id: CraftId, lvl: number): string {
  const levels = id === 'woodcutting' ? [1, 2] : id === 'mining' ? [1] : [];
  const t = levels.filter((L) => lvl > L).map((L) => `${id === 'mining' ? 'deposits' : 'trees'} of level ${L} +${Math.round((gatherSpeed(lvl, L) - 1) * 100)}%`);
  return t.length ? ` <b>Your speed: ${t.join(', ')}.</b>` : '';
}
/** trener: rzemiosła, których uczy, i czy handluje (smoła, liny) */
export interface TrainerView { ids: CraftId[]; name: string; trade?: boolean }

export class CraftingWindow {
  private readonly root = document.createElement('div');
  open = false;
  /** trener: rzemiosło, którego uczy (przycisk nauki), albo null – podgląd (K) */
  private trainer: TrainerView | null = null;
  /** zakładka w podglądzie (K) */
  private tab: CraftId = 'fishing';
  message = '';
  /** przycisk handlu u trenera (kapitan Borro – smoła i liny) */
  onTrade: () => void = () => {};

  constructor(host: HTMLElement, private readonly state: () => { crafting: Crafting; gold: number }, private readonly onTrain: (id: CraftId) => void) {
    this.root.className = 'craft panel9';
    this.root.style.display = 'none';
    host.append(this.root);
    this.root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      if (b.dataset.train) this.onTrain(b.dataset.train as CraftId);
      else if (b.dataset.tab) { this.tab = b.dataset.tab as CraftId; this.refresh(); }
      else if (b.classList.contains('ctrade')) this.onTrade();
      else if (b.classList.contains('sclose')) this.hide();
    });
    addEventListener('keydown', (e) => { if (this.open && e.key === 'Escape') this.hide(); });
  }

  /** podgląd (K) albo okno trenera */
  show(trainer: TrainerView | null = null) { this.trainer = trainer; this.message = ''; this.open = true; this.root.style.display = ''; this.refresh(); }
  hide() { this.open = false; this.trainer = null; this.root.style.display = 'none'; }
  toggle() { if (this.open) this.hide(); else this.show(); }

  refresh() {
    if (!this.open) return;
    const { crafting: c, gold } = this.state();
    const ids: CraftId[] = this.trainer ? this.trainer.ids : [this.tab];
    const col = (id: CraftId) => {
      const s = c[id], [p, need] = craftProgress(s), max = s.lvl >= CRAFT_MAX;
      const next = s.lvl + 1;
      const tiers = Array.from({ length: CRAFT_MAX }, (_, i) => {
        const L = i + 1, what = tierText(id, L);
        const st = L <= s.lvl ? 'done' : L === next && canTrain(s) ? 'ready' : 'locked';
        const req = L === 1 ? 'from the start' : `${fmt(CRAFT_EXP[i])} exp · ${fmt(trainFee(L))} gold`;
        return `<div class="ctier ${st}"><span class="cl">${L}</span><span class="cw">${esc(what)}<small>${req}</small></span></div>`;
      }).reverse().join('<div class="clink"></div>');
      const nextTxt = max ? 'Mastered.' : canTrain(s) ? `Ready: learn level ${next} from ${CRAFT_TRAINER[id]} (${fmt(trainFee(next))} gold).`
        : `Next level ${next}: ${fmt(CRAFT_EXP[s.lvl])} exp, then training (${fmt(trainFee(next))} gold).`;
      const btn = this.trainer && !max
        ? `<button class="mbtn ctrain" data-train="${id}"${canTrain(s) && gold >= trainFee(next) ? '' : ' disabled'}>Learn level ${next} – ${fmt(trainFee(next))} gold</button>` : '';
      return `<div class="ccol"><div class="chead"><b>${CRAFT_NAMES[id]}</b><span>Level ${s.lvl} / ${CRAFT_MAX}</span></div>`
        + `<div class="cbar"><i style="width:${Math.round((p / need) * 100)}%"></i><span>${max ? 'max' : `${fmt(s.exp)} / ${fmt(CRAFT_EXP[s.lvl])} exp`}</span></div>`
        + `<div class="cnext">${nextTxt}</div>${btn}<div class="cinfo">${INFO[id]}${speedNow(id, s.lvl)}</div><div class="ctree">${tiers}</div></div>`;
    };
    const title = this.trainer ? this.trainer.name : 'Crafting skills';
    const greet = this.trainer ? `“Show me what you have learned, and I will teach you more.”`
      : 'Crafting gives experience. With enough experience a trainer teaches you the next level.';
    const tabs = this.trainer ? '' : `<div class="ctabs">${CRAFTS.map((id) => `<button data-tab="${id}" class="${id === this.tab ? 'on' : ''}">${CRAFT_NAMES[id]} <small>${c[id].lvl}</small></button>`).join('')}</div>`;
    const trade = this.trainer?.trade ? '<button class="mbtn ctrade">Trade – tar and rope</button>' : '';
    this.root.innerHTML = `<div class="shead"><span>${esc(title)}</span><button class="sclose" aria-label="Close">×</button></div>`
      + `<div class="sgreet">${greet}</div>${tabs}${trade}<div class="ccols${ids.length === 1 ? ' one' : ids.length > 2 ? ' three' : ''}">${ids.map(col).join('')}</div>`
      + `<div class="sfoot"><span class="smsg${this.message.startsWith('You learned') ? ' ok' : ''}">${esc(this.message)}</span><span>Gold: <b>${fmt(gold)}</b></span></div>`;
    // drzewko od poziomu 10 u góry – przewinięte do dołu (bieżące poziomy)
    for (const t of Array.from(this.root.querySelectorAll<HTMLElement>('.ctree'))) t.scrollTop = t.scrollHeight;
  }
}
