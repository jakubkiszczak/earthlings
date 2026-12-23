// Połączenie z serwerem wspólnego świata (server/). Bez serwera gra działa dalej solo.
import type { Room } from '@colyseus/sdk';
import { BALANCE } from '../data/balance';
import type { Look } from '../logic/character';
import type { MobMsg, MobView } from '../logic/mobworld';
import type { PartyRules } from '../logic/party';
import { ROOM, type Acts, type LootMsg, type PartyMsg, type Reward, type Sense, type GearTiers, type JoinOptions, type Place, type Pose, type Snapshot } from '../logic/online';

/** kod zamknięcia z server/room.ts: ta sama postać weszła z innej karty */
const CLOSE_REPLACED = 4100;
/** rozłączenie przez obsługę gry (server/room.ts CLOSE_STAFF) – bez ponownego łączenia */
const CLOSE_STAFF = 4105;
/** kody odmowy wejścia (server/room.ts) – ponawianie nic nie da */
const REFUSED = [4001, 4002, 4003];

/**
 * adres serwera: VITE_SERVER_URL przy budowaniu; podgląd lokalny – ws://localhost:2567; `?server=<port>` – serwer na tym
 * komputerze (testy), `?server=off` – solo. Innego adresu nie da się podać w linku, żeby nikt nie podsunął obcego serwera.
 */
export function serverUrl(search = location.search): string | null {
  const q = new URLSearchParams(search).get('server');
  if (q === 'off') return null;
  if (q && /^\d{2,5}$/.test(q)) return `ws://localhost:${q}`;
  return (import.meta.env.VITE_SERVER_URL as string | undefined) || (import.meta.env.DEV ? 'ws://localhost:2567' : null);
}

export interface OnlineHooks {
  /** token i char – wejście z konta */
  join(): JoinOptions & { token?: string; char?: string };
  pose(): Pose | null;
  snap(s: Snapshot): void;
  chat(id: string, name: string, text: string, party: boolean): void;
  /** potwory, ich ataki, nagrody i łup ze wspólnego świata */
  mobs(v: MobView & { t: number }): void;
  mobev(e: MobMsg): void;
  reward(r: Reward): void;
  loot(l: LootMsg): void;
  took(t: { id: number; part: number; by: string }): void;
  aid(a: { from: string; kind: 'heal' | 'bless'; n: number }): void;
  /** [z u, v, do u, v, czas, czym: 'bomb' | 'tree:klatki'] */ stone(s: [number, number, number, number, number, string?]): void;
  party(p: PartyMsg | null): void;
  invite(i: { from: string } & PartyRules): void;
  /** Kamuflaż, Szczęście i zdrowie maksymalne – do zauważania przez potwory, łupu i punktów za leczenie */
  sense(): Sense;
  /** odpowiedź Dagastusa */
  oracle(text: string): void;
  sys(text: string): void;
  /** wiadomość od obsługi gry: ostrzeżenie, wyrzucenie, blokada, przerwa techniczna (okno z treścią) */
  staff?(m: { kind: string; text: string }): void;
  /** serwer nie przyjął ruchu – postać wraca do miejsca, które zna serwer */
  fix(p: Place): void;
  /** shared – serwer prowadzi też potwory */
  status(on: boolean, players: number, shared: boolean): void;
}

export class Online {
  private room: Room | null = null;
  private t = 0;
  private last = '';
  private still = 0;
  private stopped = false;
  private wasOn = false;
  private started = false;
  private senseT = 0;
  private senseS = '';
  /** własny identyfikator w świecie */
  id = '';
  constructor(private readonly url: string, private readonly hooks: OnlineHooks) {
    addEventListener('pagehide', () => { this.stopped = true; void this.room?.leave(); });
  }

  get connected() { return !!this.room; }

  private async connect(): Promise<void> {
    if (this.stopped || this.room) return;
    try {
      const { Client } = await import('@colyseus/sdk');
      // w trakcie przejścia (portal, wczytywanie) miejsce postaci jest nieustalone – spróbuj za chwilę
      if (!this.hooks.pose()) { this.retry(500); return; }
      const room: Room = await new Client(this.url).joinOrCreate(ROOM, this.hooks.join());
      room.reconnection.enabled = false;            // własne ponawianie: wejście od nowa z bieżącym miejscem postaci
      room.onMessage('hello', (m: { online: number; id: string; mobs?: boolean }) => { this.id = m.id; this.hooks.status(true, m.online, !!m.mobs); });
      room.onMessage('snap', (s: Snapshot) => this.hooks.snap(s));
      room.onMessage('chat', (m: { id: string; name: string; text: string; party?: boolean }) => this.hooks.chat(m.id, m.name, m.text, !!m.party));
      const H = this.hooks;
      for (const k of ['mobs', 'mobev', 'reward', 'loot', 'took', 'aid', 'stone', 'party', 'invite', 'oracle'] as const) room.onMessage(k, (m: never) => H[k](m));
      room.onMessage('sys', (m: string) => this.hooks.sys(m));
      room.onMessage('staff', (m: { kind: string; text: string }) => this.hooks.staff?.(m));
      room.onMessage('fix', (p: Place) => this.hooks.fix(p));
      room.onLeave((code) => this.lost(code));
      this.room = room;
      this.wasOn = true;
      this.last = this.senseS = '';
    } catch (e) {
      const err = e as { code?: number; message?: string };
      if (REFUSED.includes(err.code ?? 0)) { this.stopped = true; this.hooks.sys(`You play alone: ${err.message ?? 'the server refused the connection.'}`); return; }
      if (this.wasOn) this.retry();                 // bez serwera od początku – po cichu solo
      else console.info('Serwer wspólnego świata niedostępny – gra solo');
    }
  }

  private lost(code: number) {
    this.room = null;
    if (this.stopped) return;
    this.hooks.status(false, 0, false);
    if (code === CLOSE_STAFF) { this.stopped = true; this.hooks.sys('Disconnected by the game team. You play alone here.'); return; }
    if (code === CLOSE_REPLACED) { this.stopped = true; this.hooks.sys('This character is now playing in another tab. You play alone here.'); return; }
    this.hooks.sys('Connection to the shared world lost. Trying to reconnect…');
    this.retry();
  }
  private retry(ms = 4000 + Math.random() * 2000) { setTimeout(() => void this.connect(), ms); }

  sendChat(text: string, party = false) { this.room?.send('chat', party ? { party, text } : text); }
  sendAsk(text: string) { this.room?.send('ask', text); }
  sendActs(a: Acts) { this.room?.send('act', a); }
  sendTake(id: number, part: number) { this.room?.send('take', [id, part]); }
  sendAid(to: string, kind: 'heal' | 'bless', n: number) { this.room?.send('aid', { to, kind, n }); }
  sendStone(s: (number | string)[]) { this.room?.send('stone', s); }
  sendParty(op: Record<string, unknown>) { this.room?.send('party', op); }
  sendPowder() { this.room?.send('powder'); }
  sendInfo(gear: GearTiers, level: number, look?: Look) { this.room?.send('info', { gear, level, look }); }

  /** co klatkę (po ruchu bohatera); pierwsza klatka z ustaloną pozycją zaczyna łączenie. Poza wysyłana najwyżej `tick` razy na sekundę; bez zmian – raz na 2 s */
  update(dt: number) {
    if (!this.started && this.hooks.pose()) { this.started = true; void this.connect(); }
    if (!this.room) return;
    this.t += dt;
    this.still += dt;
    if ((this.senseT -= dt) <= 0) {
      this.senseT = 0.25;
      const x = this.hooks.sense(), k = JSON.stringify(x);
      if (k !== this.senseS) { this.senseS = k; this.room.send('sense', x); }
    }
    if (this.t < 1 / BALANCE.online.tick) return;
    this.t = 0;
    const p = this.hooks.pose();
    if (!p) return;
    const s = JSON.stringify(p);
    if (s === this.last && this.still < 2) return;
    this.last = s;
    this.still = 0;
    this.room.send('pose', { ...p, t: performance.now() / 1000 });
  }
}
