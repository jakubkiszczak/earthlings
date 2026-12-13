// Okno kowadła (kowalstwo): wybór przepisu (w prototypie gwoździe: 1 sztaba → 50 / 60), potem minigierka uderzeń
// (paczka kuznia_minigra2_uderzenie): pierścień ze strefami, suwak, spacja – uderzenie, R – rozgrzanie; paski HEAT i SHAPE,
// seria (STREAK); na końcu ocena (MASTERWORK / FINE / COMMON / CRUDE) i odbiór wyrobu. Logika: src/logic/smithing.ts.
import { GRADE_NAMES, SMITH_RECIPES, forgingDone, forgingScore, gradeOf, reheat, startForging, strike, tickForging, zoneWidth, type Forging, type Grade, type SmithRecipe, type Zone } from '../logic/smithing';
import { BALANCE } from '../data/balance';
import { MiniWindow, mgImage, esc } from './miniwin';

export interface SmithHost {
  bars(): number;
  level(): number;
  /** koniec wykuwania: zużyj sztaby, dodaj wyrób i PD – zwraca opis nagrody */
  finish(r: SmithRecipe, grade: Grade, score: number): string;
  sound(kind: 'perfect' | 'good' | 'miss' | 'done'): void;
}

const ZC: Record<Zone, string> = { perfect: '#ffd650', good: '#60ba48', weak: '#dcb846', miss: '#963428' };
/** kolory legendy na pergaminie (złoto ciemniejsze niż na pierścieniu) */
const ZL: Record<Zone, string> = { perfect: '#c89a10', good: '#3a8a2a', weak: '#a88a20', miss: '#963428' };
const ZN: Record<Zone, string> = { perfect: 'PERFECT!', good: 'GOOD', weak: 'WEAK', miss: 'TOO LATE' };
const RX = 63, RY = 92, RR = 38;

export class SmithingWindow extends MiniWindow {
  private mode: 'select' | 'forge' | 'result' = 'select';
  private f: Forging | null = null;
  private flash = 0;
  private counts: Record<Zone, number> = { perfect: 0, good: 0, weak: 0, miss: 0 };
  private result = '';
  private grade: Grade = 'common';

  constructor(host: HTMLElement, private readonly h: SmithHost) { super(host, 'mgsmith'); }

  /** F przy kowadle */
  openAnvil() { this.mode = 'select'; this.f = null; this.show(); this.render(); }

  protected key(e: KeyboardEvent, down: boolean) {
    if (!down) return;
    if (e.key === 'Escape') { this.close(); return; }
    if (this.mode !== 'forge' || !this.f) return;
    if (e.code === 'Space') { e.preventDefault(); this.hit(); }
    else if (e.key === 'r' || e.key === 'R') { if (reheat(this.f)) this.render(); }
  }

  /** uderzenie młotem (spacja; hak testów) */
  hit(): Zone | null {
    const f = this.f;
    if (!f || this.mode !== 'forge') return null;
    const z = strike(f, Math.random);
    if (!z) return null;
    this.counts[z]++;
    this.flash = 0.45;
    this.h.sound(z === 'perfect' ? 'perfect' : z === 'miss' ? 'miss' : 'good');
    if (forgingDone(f)) this.finish();
    else this.render();
    return z;
  }

  protected button(act: string) {
    if (act === 'leave') this.close();
    else if (act.startsWith('forge:')) {
      const r = SMITH_RECIPES.find((x) => x.id === act.slice(6));
      if (!r) return;
      this.f = startForging(r, Math.random);
      this.counts = { perfect: 0, good: 0, weak: 0, miss: 0 };
      this.mode = 'forge';
      this.render();
    } else if (act === 'again') { this.mode = 'select'; this.render(); }
  }

  private finish() {
    const f = this.f!;
    const sc = forgingScore(f);
    this.grade = gradeOf(sc);
    this.result = this.h.finish(f.recipe, this.grade, sc);
    this.h.sound('done');
    this.mode = 'result';
    this.render();
  }

  /** stan do testów */
  state() { return { mode: this.mode, done: this.f?.done ?? 0, strikes: this.f?.recipe.strikes ?? 0, heat: this.f?.heat ?? 1, grade: this.grade }; }

  protected tick(dt: number) {
    if (this.f && this.mode === 'forge') {
      const was = this.f.reheating > 0;
      tickForging(this.f, dt);
      if (was && !this.f.reheating) this.render();
    }
    this.flash = Math.max(0, this.flash - dt);
    this.draw();
  }

  private draw() {
    const c = this.ctx, f = this.f;
    const bg = mgImage('smith_bg');
    if (bg.complete) c.drawImage(bg, 0, 0); else { c.fillStyle = '#2a1e18'; c.fillRect(0, 0, 400, 225); }
    // rozgrzana stal na kowadle (kolor wg żaru, spłaszcza się z kształtem)
    const heat = f ? f.heat : 1, shape = f ? f.done / f.recipe.strikes : 0;
    const hot = f?.reheating ? 1 - f.reheating / BALANCE.smithing.reheat : heat;
    const col = hot > 0.75 ? ['#fff0b0', '#ffb040', '#e86020'] : hot > 0.5 ? ['#ffc060', '#e87828', '#b84818'] : ['#d07040', '#a04828', '#683020'];
    const th = Math.max(2, Math.round(5 - shape * 3)), x0 = 214 - Math.round(shape * 8), x1 = 262;
    c.fillStyle = '#1e140e'; c.fillRect(x0 - 1, 116 - th - 1, x1 - x0 + 2, th + 2);
    c.fillStyle = col[1]; c.fillRect(x0, 116 - th, x1 - x0, th);
    c.fillStyle = col[0]; c.fillRect(x0 + 2, 116 - th, x1 - x0 - 4, 1);
    c.fillStyle = col[2]; c.fillRect(x0, 115, x1 - x0, 1);
    if (this.mode !== 'forge' || !f) {
      const hm = mgImage('smith_hammer_up'); if (hm.complete) c.drawImage(hm, 0, 0);
      return;
    }
    // młot: uniesiony, po uderzeniu – na stali (trafienie) albo obok (pudło)
    const last = f.last;
    const hm = mgImage(this.flash > 0.2 ? (last === 'miss' ? 'smith_hammer_miss' : 'smith_hammer_hit') : 'smith_hammer_up');
    if (hm.complete) c.drawImage(hm, 0, 0);
    if (this.flash > 0.2 && last && last !== 'miss') {                               // iskry
      c.fillStyle = last === 'perfect' ? '#fff0a0' : '#ffb040';
      for (let k = 0; k < (last === 'perfect' ? 16 : 8); k++) {
        const a = (-170 + k * 22) * Math.PI / 180, r = 12 + ((k * 7) % 5) * 4 + (0.45 - this.flash) * 40;
        c.fillRect(Math.round(238 + r * Math.cos(a)), Math.round(112 + r * Math.sin(a) * 0.7), 2, 2);
      }
    }
    // lewy panel: pierścień, HEAT, SHAPE
    this.panel(6, 30, 114, 166);
    c.save();
    c.translate(RX, RY);
    c.fillStyle = '#1e140e'; c.beginPath(); c.arc(0, 0, RR + 6, 0, Math.PI * 2); c.fill();
    const arc = (a0: number, a1: number, color: string, w = 7) => {
      c.strokeStyle = color; c.lineWidth = w; c.beginPath();
      c.arc(0, 0, RR, (a0 - 90) * Math.PI / 180, (a1 - 90) * Math.PI / 180); c.stroke();
    };
    arc(0, 360, ZC.miss);
    for (const z of ['weak', 'good', 'perfect'] as const) { const w = zoneWidth(z, f.heat); arc(f.target - w / 2, f.target + w / 2, ZC[z]); }
    c.fillStyle = '#2a1c14'; c.beginPath(); c.arc(0, 0, RR - 5, 0, Math.PI * 2); c.fill();
    // suwak
    const a = (f.angle - 90) * Math.PI / 180;
    c.fillStyle = '#faf6e8'; c.strokeStyle = '#1e140e'; c.lineWidth = 1;
    c.fillRect(Math.round(Math.cos(a) * RR) - 3, Math.round(Math.sin(a) * RR) - 3, 6, 6);
    c.strokeRect(Math.round(Math.cos(a) * RR) - 3.5, Math.round(Math.sin(a) * RR) - 3.5, 7, 7);
    if (this.flash > 0 && last) { c.strokeStyle = ZC[last]; c.globalAlpha = this.flash / 0.45; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, RR + 6, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1; }
    c.restore();
    this.bar(42, 141, 72, 6, f.reheating ? 1 - f.reheating / BALANCE.smithing.reheat : f.heat, '#ff8c28', '#5a2a14');
    this.bar(42, 152, 72, 6, f.done / f.recipe.strikes, '#60ba48');
    // pasek wyniku (prawy górny róg)
    this.panel(304, 4, 92, 22);
    this.bar(310, 17, 80, 5, f.done ? forgingScore(f) / 100 : 0, '#60ba48');
  }

  render() {
    const f = this.f;
    if (this.mode === 'select') {
      const bars = this.h.bars(), lvl = this.h.level();
      const cards = SMITH_RECIPES.map((r) => {
        const ok = bars >= r.bars && lvl >= r.lvl;
        return `<div class="mgcard on" style="width:150px"><div class="mgt">${esc(r.name)}</div>`
          + `<div>${r.bars} Iron Bar → ${r.qty('common')} nails (${r.qty('masterwork')} on MASTERWORK)</div>`
          + `<div class="${bars >= r.bars ? 'mggreen' : 'mgred'}">Iron Bars: ${bars} / ${r.bars}</div>`
          + `<div class="${lvl >= r.lvl ? 'mggreen' : 'mgred'}">Smithing level ${r.lvl}</div>`
          + `<button class="mgbtn" data-act="forge:${r.id}" style="position:static;margin-top:3px"${ok ? '' : ' disabled'}>FORGE</button></div>`;
      }).join('');
      this.ui.innerHTML = `<div class="mgp mgt" style="left:4px;top:4px;width:200px">THE ANVIL – CHOOSE WHAT TO FORGE</div>`
        + `<div style="left:126px;top:40px">${cards}</div>`
        + `<div class="mgp" style="left:126px;top:120px;width:150px">Smelt iron ore into bars at the hearth (4 ores = 1 bar). New recipes come with higher Smithing levels.</div>`
        + `<button class="mgbtn alt" data-act="leave" style="left:350px;top:204px">LEAVE</button>`;
      return;
    }
    if (this.mode === 'forge' && f) {
      const z = f.last, hint = f.reheating ? 'REHEATING THE STEEL…'
        : z === 'miss' ? 'MISSED – COOLER STEEL, SMALLER ZONES. REHEAT [R]' : z === 'perfect' ? 'PERFECT HIT! THE STEEL FLATTENS – KEEP THE STREAK'
        : f.heat < 0.6 ? 'THE STEEL IS COOLING – REHEAT [R]' : '[SPACE] WHEN THE SLIDER IS IN THE GREEN – GOLD: PERFECT';
      this.ui.innerHTML = `<div class="mgp mgt" style="left:4px;top:4px;width:200px">FORGING: ${esc(f.recipe.name.toUpperCase())}</div>`
        + `<div class="mgt" style="left:6px;top:33px;width:114px;text-align:center">STRIKE!</div>`
        + `<div class="mgt mgwhite" style="left:6px;top:${RY + 6}px;width:114px;text-align:center">${f.done}/${f.recipe.strikes}</div>`
        + `<div style="left:12px;top:140px">HEAT</div><div style="left:12px;top:151px">SHAPE</div>`
        + `<div class="mgt ${f.streak ? 'mggold' : 'mgred'}" style="left:12px;top:162px">STREAK ×${f.streak}</div>`
        + `<div style="left:12px;top:174px;width:104px;font-size:6px;line-height:7px"><span style="color:#b89a20">■</span> PERFECT +12 <span style="color:#3a8a2a">■</span> GOOD +8<br><span style="color:#a88a20">■</span> WEAK +3 <span style="color:#963428">■</span> MISS 0</div>`
        + `<div class="mgt" style="left:310px;top:7px">ACCURACY ${f.done ? forgingScore(f) : 0}%</div>`
        + (z ? `<div class="mgbig ${z === 'miss' ? 'mgred' : z === 'perfect' ? 'mggold' : 'mgwhite'}" style="left:160px;top:56px;width:160px">${ZN[z]}</div>`
          + `<div class="mgt mgwhite" style="left:160px;top:72px;width:160px;text-align:center">${z === 'miss' ? 'STREAK LOST' : `+${BALANCE.smithing.pts[z]}  STREAK ×${f.streak}`}</div>` : '')
        + `<div class="mgp dark mgt" style="left:6px;top:204px;width:378px;text-align:center">${hint}</div>`;
      return;
    }
    if (this.mode === 'result' && f) {
      const sc = forgingScore(f), g = this.grade;
      this.ui.innerHTML = `<div class="mgp" style="left:12px;top:12px;width:200px">`
        + `<div class="mgbig mggold" style="position:static">${esc(f.recipe.name.toUpperCase())} FORGED!</div>`
        + `<div class="mgbig" style="position:static;color:#402a1a">ACCURACY ${sc}%</div>`
        + `<div class="mgt" style="text-align:center;margin-bottom:3px">${GRADE_NAMES[g]}</div>`
        + (['perfect', 'good', 'weak', 'miss'] as Zone[]).map((z) => `<div class="mgrow"><span><span style="color:${ZL[z]}">■</span> ${z.toUpperCase()}</span><b>${this.counts[z]}</b><span>hits</span></div>`).join('')
        + `<div class="mgrow"><span>BEST STREAK</span><b>×${f.best}</b><span></span></div>`
        + `<div class="mgp" style="position:static;margin-top:4px;background:#ffd048">${esc(this.result)}</div>`
        + `<div class="mgdim" style="margin-top:3px">Over 90%: MASTERWORK · 75–89%: FINE · 50–74%: COMMON · under 50%: CRUDE</div></div>`
        + `<button class="mgbtn" data-act="again" style="left:230px;top:204px">FORGE AGAIN</button>`
        + `<button class="mgbtn alt" data-act="leave" style="left:330px;top:204px">LEAVE</button>`;
    }
  }
}
