// Łącznik panelu superadmina z serwerem gry: lista osób online, rozłączanie, ogłoszenia i przerwa techniczna.
// Pokój świata rejestruje się tu przy starcie; panel woła tylko te metody (awaria panelu nie zatrzymuje gry).
export interface OnlinePlayer { session: string; account: string | null; char: string | null; name: string; level: number; cls: string; race: string; cell: [number, number]; party: string | null }
export interface GameLink {
  online(): OnlinePlayer[];
  kick(account: string, message: string): number;
  announce(text: string): void;
  maintenance(seconds: number, message: string): void;
}
export class Hub {
  room: GameLink | null = null;
  readonly started = Date.now();
  /** najwięcej osób online od północy (UTC) */
  peak = { day: '', n: 0 };
  /** przerwa techniczna: od kiedy wejścia są zamknięte (ms) */
  closedAt: number | null = null;
  note(n: number) {
    const d = new Date().toISOString().slice(0, 10);
    if (this.peak.day !== d) this.peak = { day: d, n: 0 };
    this.peak.n = Math.max(this.peak.n, n);
  }
}
