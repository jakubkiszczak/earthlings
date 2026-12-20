// Party: okno z ustawieniami podziału (exp, łup), członkami i zapraszaniem, zaproszenie od innego gracza i paski zdrowia drużyny.
// Zasady – src/logic/party.ts; wszystko rozstrzyga serwer.
import './party.css';
import { BALANCE } from '../data/balance';
import type { PartyMsg } from '../logic/online';
import type { ExpMode, LootMode, PartyRules } from '../logic/party';

const EXP: [ExpMode, string, string][] = [
  ['equal', 'Equal shares', `Everyone nearby gets the same, whatever they did (up to ${BALANCE.party.levelGap} levels apart)`],
  ['share', 'By contribution', 'Damage, healing, blessings and curses all count'],
];
const LOOT: [LootMode, string, string][] = [
  ['free', 'Whoever picks it up', 'Everyone sees the loot, the first one takes it'],
  ['random', 'Random', 'Each monster picks a lucky party member'],
  ['share', 'By contribution', 'The highest contribution takes the loot'],
];
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export interface PartyDeps {
  online(): boolean; myId(): string;
  /** gracze w pobliżu, których można zaprosić */
  nearby(): { id: string; name: string; level: number }[];
  send(op: Record<string, unknown>): void;
}

export class PartyWindow {
  private readonly win = document.createElement('div');
  private readonly ask = document.createElement('div');
  private readonly bar = document.createElement('div');
  private rules: PartyRules = { exp: 'equal', loot: 'free' };
  party: PartyMsg | null = null;
  private html = '';
  private askT = 0;

  constructor(host: HTMLElement, private readonly d: PartyDeps) {
    this.win.className = 'partywin panel9'; this.ask.className = 'partyask panel9'; this.bar.className = 'partybar';
    this.win.hidden = this.ask.hidden = this.bar.hidden = true;
    host.append(this.bar, this.win, this.ask);
    this.win.addEventListener('change', (e) => {
      const i = e.target as HTMLInputElement;
      this.rules = { ...this.rules, [i.name === 'pexp' ? 'exp' : 'loot']: i.value };
      if (this.party) d.send({ op: 'rules', rules: this.rules });
      this.render();
    });
    this.win.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'close') this.toggle(false);
      else if (act === 'create') d.send({ op: 'create', rules: this.rules });
      else if (act === 'leave') d.send({ op: 'leave' });
      else if (act) d.send({ op: act, to: b.dataset.id });
    });
    this.ask.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      d.send({ op: 'answer', yes: b.dataset.act === 'yes' });
      this.ask.hidden = true;
    });
  }

  get open() { return !this.win.hidden; }
  toggle(on = !this.open) { this.win.hidden = !on; this.html = ''; this.render(); }
  set(p: PartyMsg | null) {
    this.party = p;
    if (p) this.rules = { exp: p.exp, loot: p.loot };
    this.render();
  }
  invited(i: { from: string } & PartyRules) {
    const name = (l: readonly (readonly [string, string, string])[], k: string) => l.find((x) => x[0] === k)?.[1] ?? '';
    this.ask.innerHTML = `<div><b>${esc(i.from)}</b> invites you to a party</div><small>Experience: ${name(EXP, i.exp)}<br>Loot: ${name(LOOT, i.loot)}</small>
      <div class="pbtns"><button class="mbtn" type="button" data-act="yes">Join</button><button class="mbtn" type="button" data-act="no">Decline</button></div>`;
    this.ask.hidden = false;
    this.askT = BALANCE.party.invite;
  }
  /** odświeżanie listy graczy w pobliżu i wygaśnięcie zaproszenia */
  update(dt: number) {
    if (!this.ask.hidden && (this.askT -= dt) <= 0) this.ask.hidden = true;
    if (this.open) this.render();
  }

  private render() {
    const p = this.party, me = this.d.myId(), lead = !p || p.leader === me;
    this.bar.hidden = !p;
    if (p) this.bar.innerHTML = p.members.filter((m) => m.id !== me).map((m) => `<div class="pm${m.hp <= 0 ? ' dead' : ''}">${m.id === p.leader ? '★ ' : ''}${esc(m.name)} · ${m.level}<i><b style="width:${Math.round(m.hp * 100)}%"></b></i></div>`).join('');
    if (!this.open) return;
    const radio = (n: string, l: readonly (readonly [string, string, string])[], v: string) => l.map(([k, t, desc]) =>
      `<label class="prow${k === v ? ' on' : ''}"><input type="radio" name="${n}" value="${k}"${k === v ? ' checked' : ''}${lead ? '' : ' disabled'}><span>${t}<br><small>${desc}</small></span></label>`).join('');
    const head = '<div class="shead"><span>Party</span><button class="sclose" type="button" data-act="close" aria-label="Close">×</button></div>';
    let h = head;
    if (!this.d.online()) h += '<div class="pnote">You play alone. Parties need the shared world.</div>';
    else {
      if (p) {
        h += p.members.map((m) => `<div class="prow"><span>${m.id === p.leader ? '★ ' : ''}${esc(m.name)} <small>lvl ${m.level}</small></span>${lead && m.id !== me ? `<button class="mbtn" type="button" data-act="kick" data-id="${esc(m.id)}">Remove</button>` : ''}</div>`).join('');
        const near = lead && p.members.length < BALANCE.party.max ? this.d.nearby().filter((n) => !p.members.some((m) => m.id === n.id)) : [];
        if (lead) h += `<h4>Players nearby</h4>${near.map((n) => `<div class="prow"><span>${esc(n.name)} <small>lvl ${n.level}</small></span><button class="mbtn" type="button" data-act="invite" data-id="${esc(n.id)}">Invite</button></div>`).join('') || '<div class="pnote">Nobody to invite right now.</div>'}`;
      }
      h += `<h4>Experience</h4>${radio('pexp', EXP, this.rules.exp)}`;
      if (p?.gap && p.exp === 'equal') h += `<div class="pnote warn">More than ${BALANCE.party.levelGap} levels apart: experience is shared by contribution.</div>`;
      h += `<h4>Loot</h4>${radio('ploot', LOOT, this.rules.loot)}`;
      h += p ? '<button class="mbtn" type="button" data-act="leave">Leave party</button>' : '<button class="mbtn" type="button" data-act="create">Create party</button>';
    }
    if (h !== this.html) { this.html = h; this.win.innerHTML = h; }
  }
}
