import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

/*
 * The database in memory, for tests that run SQL without Supabase or Docker. PGlite is real Postgres
 * compiled to WebAssembly: one connection, no extensions beyond the built-ins. What Supabase provides
 * (the anon / authenticated / service_role roles, auth.users, auth.uid(), auth.jwt(), its default grants,
 * and storage.buckets / storage.objects) is stubbed below, then every migration is applied in filename order.
 */

export const MIGRATIONS = path.resolve(__dirname, "../../supabase/migrations");

/** Supabase's roles, auth schema and default grants, as far as the migrations need them. */
const SUPABASE_STUBS = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text, owner uuid, metadata jsonb, created_at timestamptz default now(), unique (bucket_id, name));
alter table storage.objects enable row level security;
`;

export type Row = Record<string, unknown>;

export interface BootOptions {
  /** Stop before this migration file (exclusive), run `beforeMigration`, then apply the rest. */
  pauseAt?: string;
  beforeMigration?: (db: TestDb) => Promise<void>;
}

/** Applies every migration. */
export async function bootDb(options: BootOptions = {}): Promise<TestDb> {
  const db = new TestDb(new PGlite());
  await db.pg.exec(SUPABASE_STUBS);
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    if (options.pauseAt && file === options.pauseAt && options.beforeMigration) await options.beforeMigration(db);
    try {
      await db.pg.exec(readFileSync(path.join(MIGRATIONS, file), "utf8"));
    } catch (e) {
      throw new Error(`${file}: ${(e as Error).message}`);
    }
  }
  return db;
}

export class TestDb {
  private adminClaims = new Map<string, { claims: string; personId: string }>();
  constructor(readonly pg: PGlite) {}

  async q<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    try {
      return (await this.pg.query<T>(sql, params)).rows;
    } catch (e) {
      throw new Error(`${(e as Error).message}\n  in: ${sql.trim().slice(0, 160)}`);
    }
  }

  async one<T = Row>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    return (await this.q<T>(sql, params))[0];
  }

  /** The first column of the first row. */
  async val<T = unknown>(sql: string, params: unknown[] = []): Promise<T> {
    const row = await this.one<Row>(sql, params);
    return (row ? Object.values(row)[0] : undefined) as T;
  }

  /** The error message, or throws if the statement succeeded. */
  async error(sql: string, params: unknown[] = []): Promise<string> {
    try {
      await this.pg.query(sql, params);
    } catch (e) {
      return (e as Error).message;
    }
    throw new Error(`Expected an error from: ${sql.trim().slice(0, 160)}`);
  }

  /** The SQLSTATE of the error, or throws if the statement succeeded. */
  async errorCode(sql: string, params: unknown[] = []): Promise<string> {
    try {
      await this.pg.query(sql, params);
    } catch (e) {
      return String((e as { code?: string }).code);
    }
    throw new Error(`Expected an error from: ${sql.trim().slice(0, 160)}`);
  }

  /** The table owner: bypasses RLS and grants, like the Supabase dashboard or a migration. */
  async asOwner() {
    await this.pg.exec("reset role;");
    await this.setClaims("");
  }

  /** The daily run's secret key. */
  async asService() {
    await this.pg.exec("reset role; set role service_role;");
    await this.setClaims("");
  }

  /** Someone with a link and no session. */
  async asAnon() {
    await this.pg.exec("reset role; set role anon;");
    await this.setClaims("");
  }

  /** Signed in, but not an admin. */
  async asSignedIn(email = "member@example.org") {
    await this.asOwner();
    const userId = await this.val<string>(`insert into auth.users (email) values ($1) returning id`, [email]);
    await this.pg.exec("set role authenticated;");
    await this.setClaims(JSON.stringify({ sub: userId, email, amr: [{ method: "otp", timestamp: now() }] }));
  }

  /** An admin who signed in just now (is_admin() needs a sign-in under 7 days old). Returns their person id. */
  async asAdmin(email = "admin@sdc.example"): Promise<string> {
    let admin = this.adminClaims.get(email);
    if (!admin) {
      await this.asOwner();
      const userId = await this.val<string>(`insert into auth.users (email) values ($1) returning id`, [email]);
      const personId = await this.val<string>(
        `insert into public.people (email, user_id, first_name, last_name) values ($1, $2, 'Ada', 'Admin') returning id`,
        [email, userId],
      );
      await this.q(`insert into public.admins (person_id) values ($1)`, [personId]);
      admin = { claims: JSON.stringify({ sub: userId, email, amr: [{ method: "otp", timestamp: now() }] }), personId };
      this.adminClaims.set(email, admin);
    }
    await this.pg.exec("reset role; set role authenticated;");
    await this.setClaims(admin.claims);
    return admin.personId;
  }

  private async setClaims(claims: string) {
    await this.pg.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
  }
}

const now = () => Math.floor(Date.now() / 1000);
