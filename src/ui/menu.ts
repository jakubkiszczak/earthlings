// Menu: logowanie (konto na serwerze, gdy gra go ma, albo gra bez konta) → menu główne (Join and play / Ustawienia gry / Wesprzyj / Ustawienia konta) →
// wybór postaci (jeden przewijany rząd, podgląd jak w grze) → kreator (nazwa, rasa, klasa, wygląd, atrybuty).
// DOM nad tłem z ilustracją ekranu wczytywania; grafiki ramek z HUD, tekst fontem Jersey 15, skala całkowita (--s).
import { sfx } from '../audio/sfx';
import { music } from '../audio/music';
import { assetUrl } from '../assets';
import { CharSheet } from '../chars/sheet';
import { drawPortrait } from '../chars/portrait';
import { CH, CW, type CharLook, type Gear } from '../chars/chargen';
import { portraitArt } from './art';
import { dollReady, lookLoaded, playerSheet, prepareLook } from '../chars/doll';
import { loadMinotaur, minoKit, minotaurLoaded, minotaurSheet } from '../chars/minotaur';
import { GIANT_KINDS, loadPack, packLoaded, packSheet } from '../chars/racepack';
import { startSkills } from '../logic/skilltree';
import {
  ATTRS, BEARDS, CLASSES, classAllowed, classInfo, FURS, HORNS, isPackRace, LOINS, MINO_EYES, SCARS, RACE_CLASSES, GENDERS, HAIR_COLORS, HAIR_STYLES, RACE_HAIR, RACES, SKINS, START_POINTS, addAttrs, baseAttributes, canHaveBeard,
  defaultLook, derived, nameError, normalizeLook,
  type AttrId, type Attributes, type ClassId, type LockedClassId, type Look, type Race,
} from '../logic/character';
import { MAX_CHARS, newId, type SavedChar } from '../logic/save';
import { errText, type GameStore } from '../net/account';
import { checkPassword, forgetPassword, formatLeft, hasPassword, rememberPassword } from '../logic/account';
import './menu.css';

const DIR_ORDER: [string, boolean][] = [['S', false], ['SE', false], ['E', false], ['NE', false], ['N', false], ['NE', true], ['E', true], ['SE', true]];
const swatches = (l: { id: string; swatch: string }[]) => Object.fromEntries(l.map((x) => [x.id, x.swatch]));
const SKIN_SWATCH = swatches(SKINS);

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};

export const lookOf = (c: Pick<SavedChar, 'race' | 'cls' | 'look'>) => ({ race: c.race, cls: c.cls, ...c.look });
/** wygląd dla dawnego generatora postaci (portret zastępczy, gdy brak grafik paper doll) */
export const legacyLook = (c: Pick<SavedChar, 'race' | 'cls' | 'look'>): CharLook => ({
  race: c.race, cls: c.cls, build: 'normal',
  hair: ({ black: 'black', platinum: 'white', gray: 'white', blond: 'blond' } as const)[c.look.hairColor as 'black'] ?? 'brown',
  beard: ({ stubble: 'short', medium: 'short', long: 'long', mustache: 'mustache' } as const)[c.look.beard.split(':')[0] as 'long'] ?? 'none',
});
type PreviewLook = Omit<ReturnType<typeof lookOf>, 'cls'> & { cls: ClassId | LockedClassId; gear?: Gear; /** wersja półolbrzyma */ kind?: string };
export const titleOf = (c: Pick<SavedChar, 'race' | 'cls'>) => `${RACES[c.race].name} · ${CLASSES[c.cls].name}`;


/** animowany podgląd postaci na płótnie (obrót strzałkami / automatycznie) */
const DIRS8_ORDER: [string, boolean][] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'].map((d) => [d, false]);
/** wycinek klatki postaci paper doll (82×93) z marginesem na miecz */
const DOLL_CROP: [number, number, number, number] = [8, 14, 66, 75];

export class Preview {
  readonly canvas = el('canvas', 'pv');
  private sheet: CharSheet | null = null;
  /** kadr klatki 82×93 (stopy w 41,82): paper doll – DOLL_CROP, minotaur – własny (szerszy topór, rogi) */
  private crop = DOLL_CROP;
  private dir = 0;
  private t = 0;
  constructor(private readonly scale: number, private readonly walk = false) {
    this.canvas.width = CW * scale;
    this.canvas.height = CH * scale;
  }
  private want: PreviewLook | null = null;
  set(look: PreviewLook) {
    this.want = look;
    if (look.race === 'minotaur') {
      // minotaur: gotowe arkusze z generatora (bez wyglądu paper doll), przebarwione wg ekwipunku i sierści;
      // nowa postać – topór (wojownik) albo łuk (łowca) i przepaska
      const female = look.gender === 'female', gear = look.gear ?? { weapon: 1, shield: 0, armor: 0, helm: 0, boots: 0, gloves: 0, legs: 1 };
      const ml = { fur: look.fur, horns: look.horns, eyes: look.eyes, loin: look.loin, scar: look.scar, kit: minoKit(look.cls), cls: look.cls };
      if (minotaurLoaded(female, ml)) { this.show(minotaurSheet(female, gear, ml)); return; }
      void loadMinotaur(female, ml).then(() => { if (this.want === look) this.show(minotaurSheet(female, gear, ml)); });
      return;
    }
    if (isPackRace(look.race)) {
      const gear = look.gear ?? { weapon: 1, shield: 0, armor: 0, helm: 0, boots: 0, gloves: 0, legs: 0 };
      if (packLoaded(look, true)) { this.show(packSheet(look, gear)); return; }
      void loadPack(look, true).then(() => { if (this.want === look) this.show(packSheet(look, gear)); });
      return;
    }
    const cls = look.cls as ClassId;              // pozostałe rasy – tylko klasy grywalne
    if (!dollReady()) { this.show(new CharSheet(legacyLook({ race: look.race, cls, look }))); return; }
    // warstwy wyglądu doczytywane w tle; podgląd zmienia się, gdy są gotowe (i gdy to nadal wybrany wygląd)
    if (lookLoaded(look)) { this.show(playerSheet(look)); return; }
    void prepareLook(look).then(() => { if (this.want === look) this.show(playerSheet(look)); });
  }
  private show(sheet: CharSheet) {
    this.sheet?.destroy();
    this.sheet = sheet;
    const doll = 'eightDir' in sheet;
    this.crop = (sheet as { crop?: [number, number, number, number] }).crop ?? DOLL_CROP;
    this.canvas.width = (doll ? this.crop[2] : CW) * this.scale;
    this.canvas.height = (doll ? this.crop[3] : CH) * this.scale;
    this.draw();
  }
  private get order() { return this.sheet && 'eightDir' in this.sheet ? DIRS8_ORDER : DIR_ORDER; }
  turn(d: number) { const n = this.order.length; this.dir = (this.dir + d + n) % n; this.draw(); }
  tick(dt: number) { this.t += dt; this.draw(); }
  private draw() {
    if (!this.sheet) return;
    const ctx = this.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const [d, flip] = this.order[this.dir % this.order.length];
    const f = this.walk ? `walk${Math.floor(this.t * 8) % 4}` : `idle${Math.floor(this.t * 1.6) % 2}`;
    ctx.save();
    if (flip) { ctx.translate(this.canvas.width, 0); ctx.scale(-1, 1); }
    const name = `hero_${d}_${f}`;
    if ('eightDir' in this.sheet) {
      // klatki przycięte do pikseli: ustawienie po kotwicy (stopy w tym samym miejscu płótna)
      const [, , , , ax, ay] = this.sheet.frame(name);
      this.sheet.drawTo(ctx, name, (41 - this.crop[0] - ax) * this.scale, (82 - this.crop[1] - ay) * this.scale, this.scale);
    } else this.sheet.drawTo(ctx, name, 0, 0, this.scale);
    ctx.restore();
  }
  destroy() { this.want = null; this.sheet?.destroy(); }
}

/** portret do HUD: głowa z klatki S w powiększeniu, jako obraz (data URL) */
export function portraitOf(c: Pick<SavedChar, 'race' | 'cls' | 'look'>, gear?: Gear): string {
  const art = portraitArt(c.race, c.cls, c.look.gender);
  if (art) return art;
  return drawPortrait({ ...legacyLook(c), gear }).toDataURL();
}

export interface MenuApi {
  /** toSelect – od razu wybór postaci (powrót z gry przez „Exit to menu”) */
  show(toSelect?: boolean): void;
  hide(): void;
  /** do testów: utwórz postać z domyślnymi wartościami i wejdź do gry */
  quickPlay(name?: string, race?: Race, cls?: ClassId, look?: Partial<Look>): void;
}

export function createMenu(store: GameStore, onPlay: (c: SavedChar) => void, gearOf?: (c: SavedChar) => Gear): MenuApi {
  const root = el('div', 'menu');
  document.body.append(root);
  const previews: Preview[] = [];
  let raf = 0, last = 0;
  const loop = (ts: number) => {
    const dt = last ? (ts - last) / 1000 : 0;
    last = ts;
    for (const p of previews) p.tick(dt);
    raf = requestAnimationFrame(loop);
  };
  const clearPreviews = () => { for (const p of previews.splice(0)) p.destroy(); };

  // skala całkowita: kreator (400 × 288 pikseli natywnych) mieści się bez przewijania także na niższych ekranach (MacBook)
  const scale = () => Math.max(2, Math.min(4, Math.floor(Math.min(innerWidth / 380, innerHeight / 300))));
  function layout() {
    root.style.setProperty('--s', String(scale()));
    // logo: powiększenie całkowite, ok. 40% wysokości ekranu
    root.style.setProperty('--L', String(Math.max(1, Math.min(6, Math.floor(Math.min((innerWidth * 0.5) / 120, (innerHeight * 0.46) / 108))))));
  }
  layout();
  addEventListener('resize', layout);

  // ---------------------------------------------------------------- logowanie (na razie bez kont: „Zaloguj” wpuszcza zawsze)
  const logo = () => { const i = el('img', 'mlogo'); i.src = assetUrl('art/logo/logo_stacked_native.png'); i.alt = 'Glastemia'; return i; };
  const version = () => el('div', 'sub mver', `prototype · version ${__APP_VERSION__}`);
  const field = (label: string, type: string, auto: string) => {
    const l = el('label', 'mfield', `<span>${label}</span>`);
    const i = document.createElement('input');
    i.type = type; i.setAttribute('autocomplete', auto); i.className = 'cname'; i.setAttribute('aria-label', label);
    i.addEventListener('keydown', (e) => e.stopPropagation());
    l.append(i);
    return { l, i };
  };
  function screen(cls: string, ...kids: HTMLElement[]) {
    clearPreviews();
    stopTicker();
    root.innerHTML = '';
    root.className = 'menu ' + cls;
    const box = el('div', 'mstart');
    box.append(logo(), ...kids);
    root.append(box, version());
    return box;
  }

  const A = store.account;
  const button = (cls: string, text: string, fn?: () => void) => { const b = el('button', cls, text); b.type = fn ? 'button' : 'submit'; if (fn) b.addEventListener('click', fn); return b; };
  /** formularz: w trakcie wysyłania przycisk wyłączony, błąd pod polami */
  function onSubmit(form: HTMLFormElement, go: HTMLButtonElement, msg: HTMLElement, f: () => Promise<void>) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (go.disabled) return;
      sfx.play('click');
      go.disabled = true; msg.textContent = '';
      void f().catch((x) => { msg.textContent = errText(x); }).finally(() => { go.disabled = false; });
    });
  }
  const errLine = () => { const m = el('div', 'note merr', ''); m.setAttribute('role', 'alert'); return m; };

  function loginScreen(note = '') {
    if (A) { accountLogin(A, note); return; }
    const panel = el('form', 'mpanel panel9 mlogin');
    const user = field('Username or e-mail', 'text', 'username'), pass = field('Password', 'password', 'current-password');
    panel.append(user.l, pass.l, button('mbtn big', 'Log in'), button('mlink', 'Forgot your password?', forgotScreen), el('div', 'note', 'Accounts are not available yet – just click “Log in” to play. Characters are saved in this browser.'));
    // hasło: tylko skrót PBKDF2 w sessionStorage (potwierdzenie usunięcia postaci – logic/account.ts), nic nie jest wysyłane
    panel.addEventListener('submit', (e) => { e.preventDefault(); const pw = pass.i.value; pass.i.value = ''; sfx.play('click'); void rememberPassword(pw).finally(mainMenu); });
    screen('m-login', panel);
    user.i.focus();
  }

  /** logowanie na konto; gra bez konta – zapis w przeglądarce, bez wspólnego świata */
  function accountLogin(acc: NonNullable<typeof A>, note: string) {
    const panel = el('form', 'mpanel panel9 mlogin');
    const user = field('Username or e-mail', 'text', 'username'), pass = field('Password', 'password', 'current-password');
    const go = button('mbtn big', 'Log in'), msg = errLine();
    msg.textContent = note;
    const row = el('div', 'mrow');
    row.append(button('mbtn', 'Create account', registerScreen), button('mbtn ghost', 'Play without an account', () => { sfx.play('click'); void rememberPassword('').finally(mainMenu); }));
    panel.append(user.l, pass.l, go, msg, button('mlink', 'Forgot your password?', forgotScreen), row,
      el('div', 'note', 'Without an account you play alone and your characters are saved only in this browser.'));
    onSubmit(panel, go, msg, async () => { const pw = pass.i.value; pass.i.value = ''; await acc.signIn(user.i.value.trim(), pw); mainMenu(); });
    screen('m-login', panel);
    user.i.focus();
  }

  function registerScreen() {
    const acc = A!, panel = el('form', 'mpanel panel9 mlogin');
    const user = field('Username', 'text', 'username'), mail = field('E-mail', 'email', 'email'), pw = field('Password', 'password', 'new-password'), rep = field('Repeat password', 'password', 'new-password');
    const go = button('mbtn', 'Create account'), msg = errLine(), row = el('div', 'mrow');
    row.append(button('mbtn ghost', 'Back', () => loginScreen()), go);
    panel.append(el('h2', '', 'Create account'), user.l, mail.l, pw.l, rep.l, msg, row, el('div', 'note', 'The password needs at least 10 characters. The e-mail is only used to recover your account.'));
    onSubmit(panel, go, msg, async () => {
      if (pw.i.value !== rep.i.value) throw new Error('The passwords do not match.');
      await acc.signUp(user.i.value.trim(), mail.i.value.trim(), pw.i.value);
      mainMenu();
    });
    screen('m-login', panel);
    user.i.focus();
  }

  function forgotScreen() {
    const panel = el('form', 'mpanel panel9 mlogin');
    const mail = field('E-mail', 'email', 'email'), send = button('mbtn', A ? 'Send code' : 'Send link'), msg = errLine();
    const row = el('div', 'mrow'); row.append(button('mbtn ghost', 'Back', () => loginScreen()), send);
    panel.append(el('h2', '', 'Reset password'), mail.l, row, msg);
    onSubmit(panel, send, msg, async () => {
      if (!A) { msg.textContent = 'Password reset will work once accounts are launched. For now, just click “Log in”.'; return; }
      const to = mail.i.value.trim();
      await A.askReset(to);
      codeScreen(to);
    });
    screen('m-login', panel);
    mail.i.focus();
  }

  /** kod z e-maila i nowe hasło */
  function codeScreen(mail: string) {
    const panel = el('form', 'mpanel panel9 mlogin');
    const code = field('Code from the e-mail', 'text', 'one-time-code'), pw = field('New password', 'password', 'new-password'), rep = field('Repeat new password', 'password', 'new-password');
    const go = button('mbtn', 'Set password'), msg = errLine(), row = el('div', 'mrow');
    row.append(button('mbtn ghost', 'Back', () => loginScreen()), go);
    panel.append(el('h2', '', 'Reset password'), el('div', 'note', 'If an account with this e-mail exists, we have sent it a code. It works for 30 minutes.'), code.l, pw.l, rep.l, msg, row);
    onSubmit(panel, go, msg, async () => {
      if (pw.i.value !== rep.i.value) throw new Error('The passwords do not match.');
      await A!.doReset(mail, code.i.value, pw.i.value);
      loginScreen('Your password has been changed. Log in with the new one.');
    });
    screen('m-login', panel);
    code.i.focus();
  }

  function mainMenu() {
    const box = el('div', 'mpanel panel9 mmain');
    const btn = (label: string, fn: () => void, cls = 'mbtn big') => { const b = el('button', cls, label); b.addEventListener('click', () => { sfx.play('click'); fn(); }); return b; };
    const play = btn('Join and play', selectScreen);
    const support = el('a', 'mbtn big', 'Support us');
    support.href = 'https://www.patreon.com/cw/glastemia';
    support.target = '_blank';
    support.rel = 'noopener noreferrer';
    box.append(play, btn('Game settings', settingsScreen), support, btn('Account settings', accountScreen), btn('Log out', () => { forgetPassword(); if (store.online) void A!.signOut().finally(() => loginScreen()); else loginScreen(); }, 'mbtn ghost'));
    if (store.online) { const who = el('div', 'note'); who.textContent = `Logged in as ${A!.login}`; box.prepend(who); }
    screen('m-main', box);
    play.focus();
  }

  function settingsScreen() {
    const box = el('div', 'mpanel panel9 msettings');
    box.append(el('h2', '', 'Game settings'));
    const slider = (label: string, get: () => number, set: (v: number) => void, test: () => void) => {
      const l = el('label', 'mvol', `<span>${label}</span>`);
      const r = document.createElement('input');
      r.type = 'range'; r.min = '0'; r.max = '100'; r.value = String(Math.round(get() * 100));
      r.setAttribute('aria-label', label);
      r.addEventListener('input', () => set(Number(r.value) / 100));
      r.addEventListener('change', test);
      const v = el('b', 'mval', r.value);
      r.addEventListener('input', () => { v.textContent = r.value; });
      l.append(r, v);
      return l;
    };
    const mute = (label: string, get: () => boolean, set: (on: boolean) => void) => {
      const l = el('label', 'mvol', `<span>${label}</span>`);
      const c = document.createElement('input');
      c.type = 'checkbox'; c.checked = get();
      c.setAttribute('aria-label', label);
      c.addEventListener('change', () => set(c.checked));
      l.append(c);
      return l;
    };
    box.append(
      slider('Music volume', () => music.volume, (v) => music.setVolume(v), () => undefined),
      mute('Mute music', () => music.isMuted, (on) => music.setMuted(on)),
      slider('Sound effects volume', () => sfx.volume, (v) => sfx.setVolume(v), () => sfx.play('coin')),
      mute('Mute sound effects', () => sfx.isMuted, (on) => sfx.setMuted(on)),
      el('div', 'note', 'In game: Esc – settings, M – world map.'),
    );
    const back = el('button', 'mbtn ghost', 'Back');
    back.addEventListener('click', mainMenu);
    const row = el('div', 'mrow'); row.append(back);
    box.append(row);
    screen('m-sub', box);
  }

  function accountScreen() {
    const box = el('form', 'mpanel panel9 mlogin');
    box.append(el('h2', '', 'Account settings'), el('div', 'clabel', 'Change password'));
    const cur = field('Current password', 'password', 'current-password'), nw = field('New password', 'password', 'new-password'), rep = field('Repeat new password', 'password', 'new-password');
    const msg = errLine(), save = button('mbtn', 'Change password'), back = button('mbtn ghost', 'Back', mainMenu);
    onSubmit(box, save, msg, async () => {
      const a = cur.i.value, b = nw.i.value, same = b === rep.i.value;
      cur.i.value = nw.i.value = rep.i.value = '';
      if (!same) throw new Error('The new passwords do not match.');
      if (!store.online) throw new Error(A ? 'You are playing without an account.' : 'Accounts are not available yet – you will be able to change your password once they launch.');
      await A!.changePassword(a, b);
      msg.textContent = 'Your password has been changed. Other devices were logged out.';
    });
    const row = el('div', 'mrow'); row.append(back, save);
    box.append(cur.l, nw.l, rep.l, row, msg);
    screen('m-sub', box);
  }

  // ---------------------------------------------------------------- okna w stylu ekwipunku z gry
  /** okno jak ekwipunek: drewniana rama ze złotym obrzeżem, zielona wstęga z tytułem */
  function invWindow(title: string, cls: string) {
    const w = el('div', 'iwin ' + cls);
    w.append(el('div', 'iwtitle', esc(title)));
    return w;
  }
  /** panel w oknie: pergamin (jasny) albo zielony (podgląd postaci) */
  const ipanel = (kind: 'parch' | 'green', head?: string) => { const p = el('div', 'ipan ' + kind); if (head) p.append(el('div', 'iphead', esc(head))); return p; };
  let ticker = 0;
  const stopTicker = () => { if (ticker) { clearInterval(ticker); ticker = 0; } };

  // ---------------------------------------------------------------- wybór postaci
  function selectScreen() {
    clearPreviews();
    stopTicker();
    const purged = store.online ? [] : store.purge();
    root.innerHTML = '';
    root.className = 'menu m-sub';
    const chars = store.list();
    let sel = chars.find((c) => c.deleteAt === undefined)?.id ?? chars[0]?.id ?? null;
    const box = invWindow('Choose your character', 'iwselect');
    const slots = el('div', 'slots');
    const enter = el('button', 'iwbtn main', 'Enter the game');
    const del = el('button', 'iwbtn', 'Delete');
    const info = el('div', 'iwinfo');
    const timers: { c: SavedChar; el: HTMLElement }[] = [];
    const render = () => {
      slots.querySelectorAll('.slot').forEach((sl) => sl.classList.toggle('on', (sl as HTMLElement).dataset.id === sel));
      const c = chars.find((x) => x.id === sel);
      const pending = c?.deleteAt !== undefined;
      enter.disabled = !c || pending;
      del.disabled = !c;
      del.textContent = pending ? 'Cancel deletion' : 'Delete';
      del.classList.toggle('danger', !pending);
      info.innerHTML = pending ? `<span class="iwred">${esc(c!.name)} will be deleted soon – cancel the deletion to play again.</span>` : purged.length ? `Deleted: ${purged.map(esc).join(', ')}.` : '';
    };
    for (let i = 0; i < MAX_CHARS; i++) {
      const c = chars[i];
      const slot = el('button', 'slot' + (c ? '' : ' empty') + (c?.deleteAt !== undefined ? ' dying' : ''));
      if (c) {
        slot.dataset.id = c.id;
        // podgląd: postać tak, jak wygląda w grze (wygląd + założony ekwipunek)
        const pv = new Preview(scale());
        pv.set({ ...lookOf(c), gear: gearOf?.(c) });
        previews.push(pv);
        slot.append(pv.canvas, el('div', 'sname', esc(c.name)), el('div', 'sinfo', `${titleOf(c)}<br>level ${c.level}`));
        if (c.deleteAt !== undefined) { const t = el('div', 'stimer'); slot.append(t); timers.push({ c, el: t }); }
        slot.addEventListener('click', () => { sel = c.id; render(); });
        slot.addEventListener('dblclick', () => { if (c.deleteAt === undefined) onPlay(c); });
      } else {
        slot.append(el('div', 'splus', '+'), el('div', 'sinfo', 'Empty slot'));
        slot.addEventListener('click', () => createScreen());
      }
      slots.append(slot);
    }
    // licznik do usunięcia (co sekundę); po terminie postać znika
    const tick = () => {
      const now = Date.now();
      for (const t of timers) t.el.innerHTML = `Deleting in<br><b>${formatLeft(t.c.deleteAt! - now)}</b>`;
      if (timers.some((t) => t.c.deleteAt! <= now)) { if (store.online) { stopTicker(); void A!.load().catch(() => undefined).finally(selectScreen); } else selectScreen(); }
    };
    tick();
    if (timers.length) ticker = window.setInterval(tick, 1000);
    const create = el('button', 'iwbtn', 'New character');
    create.disabled = chars.length >= MAX_CHARS;
    create.addEventListener('click', () => createScreen());
    enter.addEventListener('click', () => { const c = chars.find((x) => x.id === sel); if (c && c.deleteAt === undefined) onPlay(c); });
    del.addEventListener('click', () => {
      const c = chars.find((x) => x.id === sel);
      if (!c) return;
      if (c.deleteAt !== undefined) {
        sfx.play('click');
        if (store.online) void A!.restore(c.id).then(selectScreen).catch((e) => { info.textContent = errText(e); });
        else { store.cancelDelete(c.id); selectScreen(); }
        return;
      }
      deleteDialog(c);
    });
    const back = el('button', 'iwbtn', 'Back');
    back.addEventListener('click', () => { stopTicker(); mainMenu(); });
    const row = el('div', 'iwrow');
    row.append(back, del, create, enter);
    // jeden rząd: strzałki przewijają o jedno miejsce, kółko myszy – w poziomie
    const sl = el('button', 'iwbtn small sarrow', '◀'), sr = el('button', 'iwbtn small sarrow', '▶');
    sl.setAttribute('aria-label', 'Scroll left'); sr.setAttribute('aria-label', 'Scroll right');
    const stepW = () => (slots.querySelector('.slot') as HTMLElement | null)?.offsetWidth ?? 100;
    const arrows = () => {
      sl.disabled = slots.scrollLeft <= 1;
      sr.disabled = slots.scrollLeft + slots.clientWidth >= slots.scrollWidth - 1;
    };
    sl.addEventListener('click', () => slots.scrollBy({ left: -stepW() }));
    sr.addEventListener('click', () => slots.scrollBy({ left: stepW() }));
    slots.addEventListener('scroll', arrows);
    slots.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); slots.scrollBy({ left: Math.sign(e.deltaY) * stepW() }); } }, { passive: false });
    const sbox = el('div', 'sscroll');
    sbox.append(sl, slots, sr);
    const pan = ipanel('green');
    pan.append(sbox);
    box.append(pan, info, row);
    if (!chars.length) box.append(el('div', 'iwnote', 'You have no characters yet – create your first one.'));
    // postacie z tej przeglądarki: przeniesienie na konto (zostają też w przeglądarce)
    const mine = store.online && A!.canImport ? store.localChars().filter((c) => c.deleteAt === undefined && !chars.some((x) => x.name.toLowerCase() === c.name.toLowerCase())) : [];
    if (mine.length && chars.length < MAX_CHARS) {
      const move = el('button', 'iwbtn', `Copy ${mine.length} character${mine.length > 1 ? 's' : ''} from this browser`);
      move.addEventListener('click', () => {
        move.disabled = true;
        void A!.importAll(mine, store.localStash()).then((r) => { selectScreen(); root.querySelector('.iwinfo')!.textContent = [r.added.length ? `Copied: ${r.added.join(', ')}.` : '', r.taken.length ? `Not copied (name taken or no free slot): ${r.taken.join(', ')}.` : ''].join(' '); })
          .catch((e) => { move.disabled = false; info.textContent = errText(e); });
      });
      const mv = el('div', 'iwrow'); mv.append(move); box.append(mv);
    }
    root.append(box);
    render();
    // szerokość rzędu: tyle pełnych miejsc, ile się mieści (najwyżej 5) – bez uciętego slotu na brzegu
    const first = slots.querySelector('.slot') as HTMLElement | null;
    if (first) {
      const cs = getComputedStyle(slots), gap = parseFloat(cs.columnGap) || 0, pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      const step = first.offsetWidth + gap, avail = window.innerWidth * 0.9 - 2 * sl.offsetWidth - 60;
      const n = Math.max(1, Math.min(5, Math.floor((avail - pad + gap) / step)));
      slots.style.width = `${n * step - gap + pad}px`;
    }
    // wybrana postać widoczna w rzędzie
    const on = slots.querySelector('.slot.on') as HTMLElement | null;
    if (on) slots.scrollLeft = Math.max(0, on.offsetLeft - slots.offsetLeft - (slots.clientWidth - on.offsetWidth) / 2);
    arrows();
  }

  /** usunięcie postaci: hasło konta, czerwone ostrzeżenie, usunięcie po 4 h (do tego czasu można anulować) */
  function deleteDialog(c: SavedChar) {
    const shade = el('div', 'iwshade');
    const dlg = invWindow('Delete character', 'iwdelete');
    const pan = ipanel('parch');
    pan.append(el('div', 'iwwarn', `This cannot be undone. <b>${esc(c.name)}</b>, the whole inventory and all gold will be deleted forever.`),
      el('div', 'iwtext', `The character is deleted <b>4 hours</b> after you confirm. Until then you can cancel the deletion on this screen.`));
    const f = el('label', 'iwfield', '<span>Account password</span>');
    const pw = document.createElement('input');
    pw.type = 'password'; pw.autocomplete = 'current-password'; pw.className = 'iwinput'; pw.setAttribute('aria-label', 'Account password');
    pw.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') ok.click(); if (e.key === 'Escape') close(); });
    f.append(pw);
    const msg = el('div', 'iwred', store.online || hasPassword() ? '' : 'You logged in without a password – log out and log in with your account password to delete characters.');
    pan.append(f, msg);
    const ok = el('button', 'iwbtn danger', 'Delete forever'), cancel = el('button', 'iwbtn', 'Cancel');
    const close = () => shade.remove();
    cancel.addEventListener('click', close);
    ok.addEventListener('click', async () => {
      ok.disabled = true;
      const p = pw.value;
      pw.value = '';
      if (store.online) {
        sfx.play('click');
        try { await A!.remove(c.id, p); close(); selectScreen(); } catch (e) { msg.textContent = errText(e); ok.disabled = false; }
        return;
      }
      const good = await checkPassword(p);
      ok.disabled = false;
      if (!good) { msg.textContent = hasPassword() ? 'Wrong password.' : 'You logged in without a password – log out and log in with your account password to delete characters.'; sfx.play('click'); return; }
      store.scheduleDelete(c.id);
      sfx.play('click');
      close();
      selectScreen();
    });
    const row = el('div', 'iwrow'); row.append(cancel, ok);
    dlg.append(pan, row);
    shade.append(dlg);
    root.append(shade);
    pw.focus();
  }

  // ---------------------------------------------------------------- kreator
  function createScreen() {
    clearPreviews();
    stopTicker();
    root.innerHTML = '';
    root.className = 'menu m-sub';
    const taken = store.list().map((c) => c.name);
    let race: Race = 'human', cls: ClassId = 'warrior';
    /** oglądana klasa, której jeszcze nie ma w grze (null – wybrana grywalna) */
    let locked: LockedClassId | null = null, kind = GIANT_KINDS[0].id;
    let look: Look = defaultLook('human');
    let alloc: Attributes = { str: 0, dex: 0, agi: 0, vit: 0, ene: 0, luc: 0 };
    const box = invWindow('New character', 'iwcreate');
    const cols = el('div', 'iwcols');
    // podgląd (zielony panel jak postać w ekwipunku)
    const left = ipanel('green');
    left.classList.add('iwpreview');
    const pv = new Preview(scale() + 1);
    previews.push(pv);
    const turnL = el('button', 'iwbtn small', '◀'), turnR = el('button', 'iwbtn small', '▶');
    turnL.title = 'Rotate'; turnR.title = 'Rotate';
    turnL.addEventListener('click', () => pv.turn(1));
    turnR.addEventListener('click', () => pv.turn(-1));
    const turn = el('div', 'turn'); turn.append(turnL, el('span', 'iwsmall', 'Rotate'), turnR);
    const summary = el('div', 'csum');
    const clsInfo = el('div', 'clsinfo');
    left.append(pv.canvas, turn, summary, clsInfo);                     // opis klasy pod podglądem (stała wysokość okna)
    // postać: imię, rasa, klasa (z opisem), płeć
    const mid = ipanel('parch', 'Character');
    const nameIn = el('input', 'iwinput') as HTMLInputElement;
    nameIn.maxLength = 16;
    nameIn.placeholder = 'Character name';
    nameIn.setAttribute('aria-label', 'Character name');
    const group = (label: string, body: HTMLElement) => { const g = el('div', 'cgrp'); g.append(el('div', 'clabel', label), body); return g; };
    /** przyciski wyboru; opts może zależeć od innych wyborów – wtedy przebudowa przy sync */
    const choice = <T extends string>(opts: { id: T; name: string }[] | (() => { id: T; name: string }[]), get: () => T, set: (v: T) => void, swatch?: Record<string, string>) => {
      const w = el('div', 'choice');
      const list = () => (typeof opts === 'function' ? opts() : opts);
      let built = '', btns: HTMLButtonElement[] = [];
      const build = () => {
        const l = list(), key = l.map((o) => o.id).join();
        if (key === built) return;
        built = key; w.innerHTML = '';
        btns = l.map((o) => {
          const b = el('button', 'opt', (swatch ? `<i style="background:${swatch[o.id]}"></i>` : '') + o.name);
          b.dataset.v = o.id;
          b.addEventListener('click', () => { set(o.id); update(); });
          w.append(b);
          return b;
        });
      };
      build();
      return { w, sync: (disabled = false) => { build(); btns.forEach((b) => { b.classList.toggle('on', b.dataset.v === get()); b.disabled = disabled; }); } };
    };
    /** wybór z długiej listy: strzałki w lewo / prawo (przewijanie), nazwa i numer; kolory – pasek próbek wokół wybranej */
    const carousel = (opts: () => { id: string; name: string; swatch?: string }[], get: () => string, set: (v: string) => void, label: string) => {
      const w = el('div', 'carousel');
      const prev = el('button', 'iwbtn small', '◀'), next = el('button', 'iwbtn small', '▶');
      prev.setAttribute('aria-label', `${label}: previous`); next.setAttribute('aria-label', `${label}: next`);
      const strip = el('div', 'cstrip'), name = el('div', 'cname2');
      const step = (d: number) => { const l = opts(), i = l.findIndex((o) => o.id === get()); set(l[(i + d + l.length) % l.length].id); update(); };
      prev.addEventListener('click', () => step(-1));
      next.addEventListener('click', () => step(1));
      w.append(prev, strip, next, name);
      return {
        w,
        sync: (disabled = false) => {
          const l = opts(), i = Math.max(0, l.findIndex((o) => o.id === get()));
          prev.disabled = next.disabled = disabled;
          w.classList.toggle('off', disabled);
          strip.innerHTML = '';
          if (l[0]?.swatch) {
            // 7 próbek: wybrana w środku, klik – wybór
            for (let k = -3; k <= 3; k++) {
              const o = l[(i + k + l.length) % l.length];
              const b = el('button', 'sw' + (k === 0 ? ' on' : ''), `<i style="background:${o.swatch}"></i>`);
              b.title = o.name; b.disabled = disabled;
              b.addEventListener('click', () => { set(o.id); update(); });
              strip.append(b);
            }
          } else strip.append(el('span', 'cval', esc(l[i]?.name ?? '')));
          name.textContent = `${l[0]?.swatch ? l[i]?.name ?? '' : ''} ${i + 1} / ${l.length}`.trim();
        },
      };
    };
    // zmiana rasy ustawia kolor skóry tej rasy (potem można go zmienić)
    const cRace = choice((Object.keys(RACES) as Race[]).map((id) => ({ id, name: RACES[id].name })), () => race, (v) => {
      if (v !== race) look = { ...look, skin: v === 'elf' ? 'fair' : look.skin === 'fair' ? 'warm' : look.skin, beard: v === 'dwarf' && look.gender === 'male' && look.beard === 'none' ? 'long' : look.beard };
      if (v !== race) locked = null;
      race = v;
      if (!classAllowed(race, cls)) cls = RACE_CLASSES[race][0];         // krasnolud: wojownik, czarodziej, uzdrowiciel
    });
    const cCls = choice(() => RACE_CLASSES[race].map((id) => ({ id, name: CLASSES[id].name })), () => locked ?? cls, (v) => { cls = v as ClassId; locked = null; });
    const cKind = choice(GIANT_KINDS, () => kind, (v) => { kind = v; });
    const cGender = choice(GENDERS, () => look.gender, (v) => {
      // minotaur: domyślne oczy płci (samiec czerwone, samica różowe), gdy nie wybrano innych
      const eyes = look.eyes === (look.gender === 'female' ? 'pink' : 'red') ? (v === 'female' ? 'pink' : 'red') : look.eyes;
      look = { ...look, gender: v, hair: HAIR_STYLES[v][0].id, eyes };
    });
    const cSkin = choice(SKINS, () => look.skin, (v) => { look = { ...look, skin: v }; }, SKIN_SWATCH);
    const colorList = () => HAIR_COLORS.map((c) => ({ id: c.id, name: c.name, swatch: c.swatch }));
    const cHair = carousel(() => HAIR_STYLES[look.gender], () => look.hair, (v) => { look = { ...look, hair: v }; }, 'Hairstyle');
    const cHairColor = carousel(colorList, () => look.hairColor, (v) => { look = { ...look, hairColor: v, beardColor: look.beard === 'none' ? v : look.beardColor }; }, 'Hair colour');
    const cBeard = carousel(() => BEARDS, () => look.beard, (v) => { look = { ...look, beard: v }; }, 'Beard');
    const cBeardColor = carousel(colorList, () => look.beardColor, (v) => { look = { ...look, beardColor: v }; }, 'Beard colour');
    const beardNote = el('div', 'hint', '');
    // minotaur: kolor sierści i rodzaj rogów
    const cFur = choice(FURS, () => look.fur ?? 'brown', (v) => { look = { ...look, fur: v }; }, Object.fromEntries(FURS.map((f) => [f.id, f.swatch])));
    const cHorns = carousel(() => HORNS, () => look.horns ?? 'both', (v) => { look = { ...look, horns: v }; }, 'Horns');
    const cEyes = choice(MINO_EYES, () => look.eyes ?? 'red', (v) => { look = { ...look, eyes: v }; }, Object.fromEntries(MINO_EYES.map((e) => [e.id, e.swatch])));
    const cLoin = choice(LOINS, () => look.loin ?? 'red', (v) => { look = { ...look, loin: v }; }, Object.fromEntries(LOINS.map((l) => [l.id, l.swatch])));
    const cScar = carousel(() => SCARS, () => look.scar ?? 'none', (v) => { look = { ...look, scar: v }; }, 'Scars');
    const furGrp = group('Fur', cFur.w), hornGrp = group('Horns', cHorns.w), eyeGrp = group('Eyes', cEyes.w), loinGrp = group('Loincloth', cLoin.w), scarGrp = group('Scars', cScar.w);
    const minoGrps = [furGrp, hornGrp, eyeGrp, loinGrp, scarGrp];
    // ork, niziołek, nieumarły: fryzura i jej kolor
    const own = () => RACE_HAIR[race] ?? RACE_HAIR.orc!;
    const cMane = carousel(() => own().styles, () => look.mane ?? 'class', (v) => { look = { ...look, mane: v }; }, 'Hairstyle');
    const cManeColor = choice(() => own().colors, () => look.maneColor ?? own().colors[0].id, (v) => { look = { ...look, maneColor: v }; }, Object.fromEntries(Object.values(RACE_HAIR).flatMap((r) => r!.colors).map((c) => [c.id, c.swatch])));
    const orcGrps = [group('Hairstyle', cMane.w), group('Hair colour', cManeColor.w)];
    // klasy w przygotowaniu (do obejrzenia, bez tworzenia postaci)
    const soon = el('div', 'choice soon');
    // atrybuty
    const attrBox = el('div', 'attrs');
    const pointsEl = el('div', 'points');
    const attrRows = ATTRS.map((a) => {
      const row = el('div', 'arow');
      const minus = el('button', 'iwbtn small', '−'), plus = el('button', 'iwbtn small', '+');
      minus.setAttribute('aria-label', `${a.name} minus`); plus.setAttribute('aria-label', `${a.name} plus`);
      const val = el('b', 'aval');
      minus.addEventListener('click', () => { if (alloc[a.id] > 0) { alloc = { ...alloc, [a.id]: alloc[a.id] - 1 }; update(); } });
      plus.addEventListener('click', () => { if (left_() > 0) { alloc = { ...alloc, [a.id]: alloc[a.id] + 1 }; update(); } });
      row.append(el('span', 'aname', `${a.name}<small>${a.hint}</small>`), minus, val, plus);
      attrBox.append(row);
      return { id: a.id as AttrId, val, minus, plus };
    });
    const left_ = () => START_POINTS - (alloc.str + alloc.dex + alloc.agi + alloc.vit + alloc.ene + alloc.luc);
    const err = el('div', 'err');
    const createBtn = el('button', 'iwbtn main', 'Create character');
    const back = el('button', 'iwbtn', 'Back');
    back.addEventListener('click', selectScreen);
    const genderGrp = group('Gender', cGender.w), kindGrp = group('Build', cKind.w);
    const clsGrp = el('div'); clsGrp.append(cCls.w, soon);
    mid.append(group('Name', nameIn), group('Race', cRace.w), group('Class', clsGrp), genderGrp, kindGrp);
    const look_ = ipanel('parch', 'Appearance');
    const humanoid = [
      group('Skin', cSkin.w),
      group('Hairstyle', cHair.w),
      group('Hair colour', cHairColor.w),
      group('Beard', (() => { const d = el('div'); d.append(cBeard.w, beardNote); return d; })()),
      group('Beard colour', cBeardColor.w),
    ];
    // rasy z gotowych arkuszy: wygląd zależy od klasy i płci
    const lookNote = el('div', 'hint', 'This race has one look for every class – choose a class and gender to see it.');
    look_.append(...humanoid, ...minoGrps, ...orcGrps, lookNote);
    const attrs = ipanel('parch', 'Attributes');
    attrs.append(pointsEl, attrBox);
    // układ: postać i atrybuty | podgląd na środku | wygląd – kolumny tej samej wysokości
    const leftCol = el('div', 'iwstack');
    leftCol.append(mid, attrs);
    cols.append(leftCol, left, look_);
    const row = el('div', 'iwrow');
    row.append(back, createBtn);
    box.append(cols, err, row);
    root.append(box);

    function update() {
      look = normalizeLook(race, look);
      const beardOk = canHaveBeard(race, look.gender), mino = race === 'minotaur', pack = isPackRace(race), giant = race === 'halfgiant';
      // minotaur: zamiast skóry, włosów i brody – sierść i rogi
      cRace.sync(); cCls.sync(); cGender.sync(); cKind.sync();
      genderGrp.style.display = giant ? 'none' : ''; kindGrp.style.display = giant ? '' : 'none';
      cSkin.sync(mino); cHair.sync(mino); cHairColor.sync(mino); cBeard.sync(!beardOk || mino); cBeardColor.sync(!beardOk || mino || look.beard === 'none');
      cFur.sync(!mino); cHorns.sync(!mino); cEyes.sync(!mino); cLoin.sync(!mino); cScar.sync(!mino);
      for (const g of minoGrps) g.style.display = mino ? '' : 'none';
      for (const g of humanoid) g.style.display = mino || pack ? 'none' : '';
      cMane.sync(); cManeColor.sync();
      for (const g of orcGrps) g.style.display = RACE_HAIR[race] ? '' : 'none';
      lookNote.style.display = pack && !RACE_HAIR[race] ? '' : 'none';
      // klasy zapowiedziane: dziś wszystkie klasy z arkusza są grywalne (UPCOMING_CLASSES puste)
      soon.innerHTML = ''; soon.style.display = 'none';
      clsInfo.textContent = classInfo(race, cls);
      createBtn.disabled = false;
      createBtn.textContent = 'Create character';
      beardNote.textContent = race === 'elf' ? 'Elves do not grow beards.' : look.gender === 'female' ? 'Women do not grow beards.' : '';
      const base = baseAttributes(race, cls), total = addAttrs(base, alloc), dv = derived(total, cls);
      for (const r of attrRows) {
        r.val.textContent = String(total[r.id]);
        r.val.classList.toggle('up', alloc[r.id] > 0);
        r.minus.disabled = alloc[r.id] <= 0;
        r.plus.disabled = left_() <= 0;
      }
      pointsEl.innerHTML = `Points to spend: <b>${left_()}</b> of ${START_POINTS}`;
      summary.innerHTML = `<b>${[...new Set([RACES[race].name, CLASSES[cls].name])].join(' · ')}</b><br>${RACES[race].trait ? `<span class="ctrait">${RACES[race].trait}</span><br>` : ''}Health <b>${dv.hp}</b> · Mana <b>${dv.mana}</b>`;
      pv.set({ race, cls: locked ?? cls, ...look, kind });
      err.textContent = '';
    }
    createBtn.addEventListener('click', () => {
      if (locked) return;
      const name = nameIn.value.trim();
      const e = nameError(name, taken);
      if (e) { err.textContent = e; nameIn.focus(); return; }
      if (left_() > 0) { err.textContent = `Spend all attribute points (${left_()} left).`; return; }
      const now = Date.now();
      const c: SavedChar = { id: newId(), name, race, cls, look: race === 'halfgiant' ? { ...look, gender: 'male', kind } : look, alloc, level: 1, exp: 0, gold: 0, pos: null, created: now, played: now, skills: startSkills(cls, race) };
      if (store.online) {
        createBtn.disabled = true;
        void A!.create(c).then(onPlay).catch((x) => { err.textContent = errText(x); createBtn.disabled = false; });
        return;
      }
      if (!store.upsert(c)) { err.textContent = 'Could not save the character (browser storage is unavailable or full).'; return; }
      onPlay(c);
    });
    nameIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') createBtn.click(); });
    update();
    nameIn.focus();
  }

  return {
    show(toSelect = false) { root.style.display = ''; if (toSelect) selectScreen(); else if (store.online) mainMenu(); else loginScreen(); if (!raf) raf = requestAnimationFrame(loop); },
    hide() { root.style.display = 'none'; clearPreviews(); stopTicker(); cancelAnimationFrame(raf); raf = 0; root.innerHTML = ''; },
    quickPlay(name = 'Tester', race: Race = 'human', cls: ClassId = 'warrior', look?: Partial<Look>) {
      const existing = store.list().find((c) => c.name === name);
      const now = Date.now();
      const c: SavedChar = existing ?? {
        id: newId(), name, race, cls, look: look ? normalizeLook(race, look) : defaultLook(race),
        alloc: { str: 4, dex: 2, agi: 0, vit: 4, ene: 0, luc: 0 }, level: 1, exp: 0, gold: 0, pos: null, created: now, played: now, skills: startSkills(cls, race),
      };
      if (!existing) store.upsert(c);
      onPlay(c);
    },
  };
}
