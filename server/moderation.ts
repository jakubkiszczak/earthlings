// Kary i ślady aktywności graczy (panel superadmina, docs/claude/panel.md): blokady, wyciszenia, ostrzeżenia, logowania, sesje gry,
// zdarzenia i czat. Aktywne kary trzymane też w pamięci – serwer gry sprawdza je przy każdej wiadomości na czacie.
import type { Db } from './db';

export type PenaltyKind = 'warn' | 'mute' | 'kick' | 'ban';
export interface Penalty { id: number; kind: PenaltyKind; reason: string; until: Date | null; created_at: Date; lifted_at: Date | null }
/** adres podawany zablokowanym graczom (odwołania) */
export const APPEAL = 'glastemia.com/contact';
/** jak długo trzymamy dane (dni) – dokument panelu, sekcja „Jak długo trzymamy dane” */
export const KEEP = { logins: 90, chat: 30, events: 180 };

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '');

export class Moderation {
  /** aktywne blokady i wyciszenia według konta */
  private readonly active = new Map<string, Penalty[]>();
  private loaded = false;
  /** serwer gry: rozłączenie konta (blokada, wyrzucenie) */
  onKick: (account: string, message: string) => void = () => undefined;

  constructor(private readonly db: Db, private readonly now: () => number = Date.now) {}

  async load() {
    const rows = await this.db.q<Penalty & { account_id: string }>("select * from penalties where lifted_at is null and kind in ('ban', 'mute') and (until is null or until > now())");
    this.active.clear();
    for (const r of rows) this.active.set(r.account_id, [...(this.active.get(r.account_id) ?? []), r]);
    this.loaded = true;
  }
  private async ready() { if (!this.loaded) await this.load(); }
  private live(account: string, kind: 'ban' | 'mute') {
    const t = this.now();
    return (this.active.get(account) ?? []).find((p) => p.kind === kind && !p.lifted_at && (!p.until || new Date(p.until).getTime() > t)) ?? null;
  }

  /** komunikat dla zablokowanego gracza albo null */
  async banned(account: string): Promise<string | null> {
    await this.ready();
    const b = this.live(account, 'ban');
    if (!b) return null;
    return `Your account is blocked${b.until ? ` until ${day(new Date(b.until))}` : ''}. Reason: ${b.reason} To appeal, write to ${APPEAL}.`;
  }
  /** wyciszenie (synchronicznie – czat) */
  muted(account: string): string | null {
    const m = this.live(account, 'mute');
    return m ? `You are muted${m.until ? ` until ${day(new Date(m.until))}` : ''}. Reason: ${m.reason}` : null;
  }
  /** ostrzeżenia, których gracz jeszcze nie widział – pokazywane raz, przy wejściu do świata */
  async warnings(account: string): Promise<string[]> {
    const rows = await this.db.q<{ id: number; reason: string }>("update penalties set seen = true where account_id = $1 and kind = 'warn' and not seen and lifted_at is null returning id, reason", [account]);
    return rows.map((r) => r.reason);
  }

  /** nowa kara; blokada i wyrzucenie rozłączają od razu */
  async punish(account: string, kind: PenaltyKind, reason: string, until: Date | null, admin: string | null): Promise<number> {
    const [row] = await this.db.q<{ id: number }>('insert into penalties (account_id, kind, reason, until, admin_id) values ($1, $2, $3, $4, $5) returning id', [account, kind, reason, until, admin]);
    await this.load();
    if (kind === 'ban') this.onKick(account, (await this.banned(account)) ?? 'Your account is blocked.');
    if (kind === 'kick') this.onKick(account, `You were disconnected by the game team. Reason: ${reason}`);
    return Number(row.id);
  }
  async lift(id: number, reason: string) {
    const [row] = await this.db.q<{ account_id: string }>('update penalties set lifted_at = now(), lift_reason = $2 where id = $1 and lifted_at is null returning account_id', [id, reason]);
    await this.load();
    return row?.account_id ?? null;
  }

  // ---------------------------------------------------------------- ślady
  async login(account: string | null, ip: string, agent: string, ok: boolean) {
    await this.db.q('insert into logins (account_id, ip, agent, ok) values ($1, $2, $3, $4)', [account, ip.slice(0, 64), agent.slice(0, 200), ok]);
  }
  async play(account: string, char: string, name: string): Promise<number> {
    const [r] = await this.db.q<{ id: number }>('insert into plays (account_id, character_id, name) values ($1, $2, $3) returning id', [account, char, name]);
    return Number(r.id);
  }
  async stop(id: number) { await this.db.q('update plays set ended_at = now() where id = $1 and ended_at is null', [id]); }
  async event(account: string, char: string | null, kind: string, detail: string) {
    await this.db.q('insert into events (account_id, character_id, kind, detail) values ($1, $2, $3, $4)', [account, char, kind, detail.slice(0, 300)]);
  }
  async chat(account: string, name: string, channel: string, text: string) {
    await this.db.q('insert into chat (account_id, name, channel, text) values ($1, $2, $3, $4)', [account, name, channel, text.slice(0, 300)]);
  }
  /** porządki: usuwanie danych starszych niż okresy z KEEP; niedokończone sesje (np. po awarii serwera) zamknięte */
  async sweep() {
    await this.db.q(`delete from logins where at < now() - interval '${KEEP.logins} days'`);
    await this.db.q(`delete from chat where at < now() - interval '${KEEP.chat} days'`);
    await this.db.q(`delete from events where at < now() - interval '${KEEP.events} days'`);
  }
  /** zgłoszenie błędu z gry; zrzut ekranu jako data URL (PNG/JPEG/WebP, najwyżej ~1,5 MB), nagranie do 10 s (WebM/MP4, najwyżej ~2,2 MB) */
  async bug(account: string | null, who: string, text: string, place: string, image: string | null, video: string | null = null) {
    const img = image && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image) && image.length <= 2_000_000 ? image : null;
    const vid = video && /^data:video\/(webm|mp4)(;codecs=[a-z0-9.,]+)?;base64,[A-Za-z0-9+/=]+$/.test(video) && video.length <= 3_000_000 ? video : null;
    await this.db.q('insert into bugs (account_id, who, text, place, image, video) values ($1, $2, $3, $4, $5, $6)', [account, who.slice(0, 60), text.slice(0, 2000), place.slice(0, 200), img, vid]);
  }
  async closeOpenPlays() { await this.db.q('update plays set ended_at = coalesce(ended_at, started_at) where ended_at is null'); }
}
