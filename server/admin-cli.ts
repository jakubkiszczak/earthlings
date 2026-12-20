// Konta administracji panelu – tylko z wiersza poleceń na serwerze (nie przez stronę):
//   npm run admin -- create <login>      nowe konto superadmina: hasło i kod do aplikacji pokazane raz
//   npm run admin -- new-code <login>    nowy sekret aplikacji (zgubiony telefon)
//   npm run admin -- disable <login>     wyłączenie konta
// Baza ta sama co serwera (DATABASE_URL albo DATA_DIR). Serwer gry może przy tym działać tylko z PostgreSQL – PGlite wymaga jego zatrzymania.
import { createAdmin } from './admin';
import { openDb } from './db';
import { newSecret, otpUrl } from './totp';

const [cmd, login] = process.argv.slice(2);
if (!cmd || !login) { console.log('Użycie: npm run admin -- create|new-code|disable <login>'); process.exit(1); }
const db = await openDb();
try {
  if (cmd === 'create') {
    const { password, secret } = await createAdmin(db, login);
    console.log(`\nKonto superadmina „${login}” utworzone.\n\nHasło (zapisz w menedżerze haseł, nie pokażę go ponownie):\n  ${password}\n`);
    console.log(`Kod do aplikacji uwierzytelniającej (Google Authenticator, Aegis, 1Password…) – wpisz ręcznie:\n  ${secret}\nalbo dodaj adres:\n  ${otpUrl(login, secret)}\n`);
  } else if (cmd === 'new-code') {
    const secret = newSecret(), r = await db.q('update admins set totp = $2 where login_key = $1 returning id', [login.toLowerCase(), secret]);
    if (!r.length) throw new Error('Nie ma takiego konta.');
    await db.q('delete from admin_sessions where admin_id = $1', [(r[0] as { id: string }).id]);
    console.log(`Nowy kod do aplikacji:\n  ${secret}\n  ${otpUrl(login, secret)}`);
  } else if (cmd === 'disable') {
    const r = await db.q('update admins set disabled = true where login_key = $1 returning id', [login.toLowerCase()]);
    console.log(r.length ? 'Konto wyłączone.' : 'Nie ma takiego konta.');
  } else throw new Error('Nieznane polecenie.');
} catch (e) { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; } finally { await db.close(); }
