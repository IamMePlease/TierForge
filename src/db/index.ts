import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _schemaReadyPromise: Promise<void> | undefined;
}

export function hasDatabaseConfig(): boolean {
  return Boolean(
    process.env['DATABASE_URL'] ||
      process.env['POSTGRES_URL'] ||
      process.env['POSTGRES_PRISMA_URL'] ||
      process.env['SQL_HOST'],
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString =
      process.env['DATABASE_URL'] ||
      process.env['POSTGRES_URL'] ||
      process.env['POSTGRES_PRISMA_URL'];

    if (connectionString) {
      const isLocal =
        connectionString.includes('localhost') ||
        connectionString.includes('127.0.0.1') ||
        connectionString.includes('sslmode=disable');

      global._postgresPool = new Pool({
        connectionString,
        ssl: isLocal ? false : { rejectUnauthorized: false },
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    } else {
      global._postgresPool = new Pool({
        host: process.env['SQL_HOST'],
        user: process.env['SQL_USER'],
        password: process.env['SQL_PASSWORD'],
        database: process.env['SQL_DB_NAME'],
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

export async function ensureSchema(): Promise<void> {
  if (!hasDatabaseConfig()) return;
  if (!global._schemaReadyPromise) {
    global._schemaReadyPromise = (async () => {
      const p = createPool();
      const check = await p.query<{
        u: string | null;
        s: string | null;
        t: string | null;
        r: string | null;
        a: string | null;
      }>(`
        SELECT
          to_regclass('public.users') AS u,
          to_regclass('public.user_sessions') AS s,
          to_regclass('public.templates') AS t,
          to_regclass('public.rankings') AS r,
          to_regclass('public.uploaded_assets') AS a
      `);
      const row = check.rows[0];
      if (row?.u && row?.s && row?.t && row?.r && row?.a) {
        return;
      }

      await p.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          uid TEXT NOT NULL UNIQUE,
          email TEXT NOT NULL DEFAULT '',
          username TEXT,
          password_hash TEXT,
          email_verified BOOLEAN NOT NULL DEFAULT false,
          display_name TEXT NOT NULL DEFAULT '',
          avatar_url TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS user_sessions (
          id SERIAL PRIMARY KEY,
          token_hash TEXT NOT NULL UNIQUE,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at TIMESTAMP NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS templates (
          id SERIAL PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          author_name TEXT NOT NULL DEFAULT 'Community',
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'General',
          tags JSONB NOT NULL DEFAULT '[]'::jsonb,
          cover_url TEXT NOT NULL DEFAULT '',
          start_mode TEXT NOT NULL DEFAULT 'empty',
          board_config JSONB NOT NULL,
          tiers_json JSONB NOT NULL,
          items_json JSONB NOT NULL,
          initial_placements_json JSONB NOT NULL,
          use_count INTEGER NOT NULL DEFAULT 0,
          is_public BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMP NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS rankings (
          id SERIAL PRIMARY KEY,
          share_id TEXT NOT NULL UNIQUE,
          user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
          template_id INTEGER REFERENCES templates(id) ON DELETE SET NULL,
          template_slug TEXT,
          title TEXT NOT NULL,
          subtitle TEXT NOT NULL DEFAULT '',
          board_config JSONB NOT NULL,
          tiers_json JSONB NOT NULL,
          items_json JSONB NOT NULL,
          placements_json JSONB NOT NULL,
          is_public BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMP NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS uploaded_assets (
          id TEXT PRIMARY KEY,
          user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          filename TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          byte_size INTEGER NOT NULL,
          data_base64 TEXT NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
      `);
    })().catch((err) => {
      global._schemaReadyPromise = undefined;
      throw err;
    });
  }
  return global._schemaReadyPromise;
}
