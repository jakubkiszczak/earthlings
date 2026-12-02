// Konto (na razie bez serwera): hasło podane przy logowaniu jest potrzebne do potwierdzenia usunięcia postaci.
// Przechowujemy tylko skrót PBKDF2 z losową solą, w sessionStorage tej karty (znika po jej zamknięciu) – hasło nigdzie
// nie jest wysyłane ani zapisywane jawnie. Po uruchomieniu kont sprawdzi je serwer.
const KEY = 'glastemia.session';
const ITER = 100_000;

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => new Uint8Array(Array.from(atob(s), (c) => c.charCodeAt(0)));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256);
  return b64(new Uint8Array(bits));
}

function store(): Storage | null { try { return sessionStorage; } catch { return null; } }

/** po zalogowaniu: zapamiętaj skrót hasła (puste hasło – brak skrótu) */
export async function rememberPassword(password: string): Promise<void> {
  const s = store();
  if (!s) return;
  if (!password) { s.removeItem(KEY); return; }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  s.setItem(KEY, JSON.stringify({ salt: b64(salt), hash: await derive(password, salt) }));
}

export function forgetPassword() { store()?.removeItem(KEY); }

/** czy w tej sesji podano hasło przy logowaniu */
export function hasPassword(): boolean { return !!store()?.getItem(KEY); }

/** sprawdzenie hasła (stałoczasowe porównanie skrótów) */
export async function checkPassword(password: string): Promise<boolean> {
  const raw = store()?.getItem(KEY);
  if (!raw || !password) return false;
  try {
    const { salt, hash } = JSON.parse(raw) as { salt: string; hash: string };
    const h = await derive(password, unb64(salt));
    let diff = h.length ^ hash.length;
    for (let i = 0; i < Math.min(h.length, hash.length); i++) diff |= h.charCodeAt(i) ^ hash.charCodeAt(i);
    return diff === 0;
  } catch { return false; }
}

/** pozostały czas do usunięcia: „3 h 59 min 12 s” */
export function formatLeft(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return `${h} h ${String(m).padStart(2, '0')} min ${String(sec).padStart(2, '0')} s`;
}
