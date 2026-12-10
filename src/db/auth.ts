import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { and, eq, gt, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { userSessions, users } from './schema.ts';
import type { AuthUser } from '../types/tier.ts';

const scryptAsync = promisify(crypto.scrypt);

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = (await scryptAsync(password, salt, 64)) as Buffer;
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function mapAuthUser(row: typeof users.$inferSelect): AuthUser {
  const uname = row.username || row.displayName || 'creator';
  return {
    id: row.id,
    uid: row.uid,
    email: row.email || '',
    username: uname,
    displayName: row.displayName || uname,
    emailVerified: row.emailVerified,
  };
}

export async function createSessionForUser(userId: number): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  await db.insert(userSessions).values({
    tokenHash,
    userId,
    expiresAt,
  });

  return rawToken;
}

export async function getSessionUser(rawToken: string): Promise<AuthUser | null> {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const rows = await db
    .select({ user: users })
    .from(userSessions)
    .innerJoin(users, eq(userSessions.userId, users.id))
    .where(and(eq(userSessions.tokenHash, tokenHash), gt(userSessions.expiresAt, now)))
    .limit(1);

  if (!rows[0]) return null;
  return mapAuthUser(rows[0].user);
}

export async function revokeSession(rawToken: string): Promise<void> {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  await db.delete(userSessions).where(eq(userSessions.tokenHash, tokenHash));
}

export async function registerUserAccount(input: {
  username: string;
  password: string;
}): Promise<
  | { status: 'ok'; token: string; user: AuthUser }
  | { status: 'conflict'; error: string }
> {
  const cleanUsername = input.username.trim();
  const usernameLower = cleanUsername.toLowerCase();

  const existingByUsername = await db
    .select()
    .from(users)
    .where(sql`lower(${users.username}) = ${usernameLower}`)
    .limit(1);

  if (existingByUsername[0]) {
    return { status: 'conflict', error: 'That username is already taken.' };
  }

  const passwordHash = await hashPassword(input.password);
  const uid = `usr_${crypto.randomBytes(10).toString('hex')}`;

  const inserted = await db
    .insert(users)
    .values({
      uid,
      email: '',
      username: cleanUsername,
      displayName: cleanUsername,
      passwordHash,
      emailVerified: true,
    })
    .returning();

  const user = mapAuthUser(inserted[0]);
  const token = await createSessionForUser(inserted[0].id);
  return { status: 'ok', token, user };
}

export async function loginWithPassword(input: {
  username: string;
  password: string;
}): Promise<
  | { status: 'ok'; token: string; user: AuthUser }
  | { status: 'invalid'; error: string }
> {
  const identLower = input.username.trim().toLowerCase();
  if (!identLower || !input.password) {
    return { status: 'invalid', error: 'Enter your username and password.' };
  }

  const rows = await db
    .select()
    .from(users)
    .where(sql`lower(${users.username}) = ${identLower}`)
    .limit(1);

  const userRow = rows[0];
  if (!userRow || !userRow.passwordHash) {
    return { status: 'invalid', error: 'Invalid username or password.' };
  }

  const ok = await verifyPassword(input.password, userRow.passwordHash);
  if (!ok) {
    return { status: 'invalid', error: 'Invalid username or password.' };
  }

  const token = await createSessionForUser(userRow.id);
  return { status: 'ok', token, user: mapAuthUser(userRow) };
}
