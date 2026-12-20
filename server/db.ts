// Baza danych: PostgreSQL pod adresem z DATABASE_URL (hasło tylko w zmiennej środowiska serwera), a bez niego ten sam PostgreSQL
// wbudowany w proces serwera (PGlite) z plikami w katalogu DATA_DIR (domyślnie .data, poza repozytorium). Zapytania są wspólne.
import { mkdirSync } from 'node:fs';

export type Row = Record<string, unknown>;
export interface Db { q<T = Row>(sql: string, args?: unknown[]): Promise<T[]>; close(): Promise<void>; kind: 'postgres' | 'pglite' }

/** kolejne zmiany schematu; wykonanych nie wolno zmieniać – tylko dopisywać nowe */
const MIGRATIONS: string[][] = [[
  `create table accounts (
    id uuid primary key default gen_random_uuid(),
    login text not null, login_key text not null unique,
    email text not null, email_key text not null unique,
    pass text not null,
    stash jsonb not null default '{"items":[]}',
    writer text, seq bigint not null default 0,
    created_at timestamptz not null default now(), seen_at timestamptz not null default now())`,
  `create table sessions (
    hash text primary key, account_id uuid not null references accounts(id) on delete cascade,
    created_at timestamptz not null default now(), expires_at timestamptz not null)`,
  'create index sessions_account on sessions(account_id)',
  `create table resets (
    account_id uuid primary key references accounts(id) on delete cascade,
    hash text not null, tries int not null default 0, expires_at timestamptz not null)`,
  `create table characters (
    id text primary key, account_id uuid not null references accounts(id) on delete cascade,
    name text not null, name_key text not null unique, race text not null, cls text not null,
    level int not null, gold bigint not null,
    data jsonb not null, grants jsonb not null, imported boolean not null default false,
    created_at timestamptz not null default now(), played_at timestamptz not null default now(), delete_at timestamptz)`,
  'create index characters_account on characters(account_id)',
  // odrzucony postęp (strażnik) – do sprawdzania nadużyć
  `create table denials (
    id bigint generated always as identity primary key, character_id text not null references characters(id) on delete cascade,
    at timestamptz not null default now(), what text not null)`,
]];

async function migrate(db: Db) {
  await db.q('create table if not exists schema_version (v int not null)');
  const at = Number((await db.q<{ v: number }>('select coalesce(max(v), 0) as v from schema_version'))[0].v);
  for (let v = at; v < MIGRATIONS.length; v++) {
    for (const sql of MIGRATIONS[v]) await db.q(sql);
    await db.q('insert into schema_version (v) values ($1)', [v + 1]);
  }
}

/** dir null – baza w pamięci (testy) */
export async function openDb(env: NodeJS.ProcessEnv = process.env, dir: string | null = env.DATA_DIR ?? '.data'): Promise<Db> {
  let db: Db;
  if (env.DATABASE_URL) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 10 });
    pool.on('error', (e) => console.error('Baza danych:', e.message));
    db = { kind: 'postgres', q: async (sql, args) => (await pool.query(sql, args)).rows as never, close: () => pool.end() };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    if (dir) mkdirSync(`${dir}/db`, { recursive: true, mode: 0o700 });
    const lite = dir ? new PGlite(`${dir}/db`) : new PGlite();
    db = { kind: 'pglite', q: async (sql, args) => (await lite.query(sql, args)).rows as never, close: () => lite.close() };
  }
  await migrate(db);
  return db;
}
