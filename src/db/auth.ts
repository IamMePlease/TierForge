import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { emailVerifications, userSessions, users } from './schema.ts';
import type { AuthUser } from '../types/tier.ts';

const scryptAsync = promisify(crypto.scrypt);
const FALLBACK_HMAC_KEY = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env['SESSION_SECRET'] || FALLBACK_HMAC_KEY;
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function hashVerificationCode(email: string, code: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${email.toLowerCase()}:${code}`)
    .digest('hex');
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
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    username: row.username || row.displayName || row.email.split('@')[0] || 'creator',
    displayName: row.displayName || row.username || row.email.split('@')[0] || 'Creator',
    emailVerified: row.emailVerified,
  };
}

export interface CodeDeliveryResult {
  deliveryMode: 'email' | 'preview';
  previewCode?: string;
}

async function dispatchVerificationCode(
  userId: number,
  email: string,
  username: string,
): Promise<CodeDeliveryResult> {
  const normalizedEmail = email.trim().toLowerCase();
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashVerificationCode(normalizedEmail, code);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  // Mark prior unconsumed codes as consumed so only the latest code works
  await db
    .update(emailVerifications)
    .set({ consumed: true })
    .where(and(eq(emailVerifications.userId, userId), eq(emailVerifications.consumed, false)));

  await db.insert(emailVerifications).values({
    userId,
    email: normalizedEmail,
    codeHash,
    expiresAt,
    attempts: 0,
    consumed: false,
  });

  const resendKey = process.env['RESEND_API_KEY']?.trim();
  if (resendKey) {
    const fromEmail =
      process.env['RESEND_FROM_EMAIL']?.trim() || 'TierForge Studio <onboarding@resend.dev>';
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [normalizedEmail],
        subject: 'Your TierForge Studio verification code',
        html: `<p>Hi <strong>${username}</strong>,</p><p>Your TierForge Studio verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px;">${code}</p><p>This code expires in 15 minutes.</p>`,
      }),
    });

    if (resp.ok) {
      return { deliveryMode: 'email' };
    }
    console.error('Resend email dispatch failed with status:', resp.status);
  }

  console.log(`[TierForge Verification Code] ${normalizedEmail} -> ${code}`);
  return { deliveryMode: 'preview', previewCode: code };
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
  email: string;
  username: string;
  password: string;
}): Promise<
  | { status: 'ok'; email: string; username: string; delivery: CodeDeliveryResult }
  | { status: 'conflict'; error: string }
> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanUsername = input.username.trim();
  const usernameLower = cleanUsername.toLowerCase();

  const existingByEmail = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${normalizedEmail}`)
    .limit(1);

  const existingByUsername = await db
    .select()
    .from(users)
    .where(sql`lower(${users.username}) = ${usernameLower}`)
    .limit(1);

  if (
    existingByUsername[0] &&
    (!existingByEmail[0] || existingByUsername[0].id !== existingByEmail[0].id)
  ) {
    return { status: 'conflict', error: 'That username is already taken.' };
  }

  const passwordHash = await hashPassword(input.password);

  if (existingByEmail[0]) {
    const existing = existingByEmail[0];
    if (existing.emailVerified && existing.passwordHash) {
      return { status: 'conflict', error: 'An account with this email already exists.' };
    }
    // Re-claim unverified or passwordless account cleanly
    const updated = await db
      .update(users)
      .set({
        email: normalizedEmail,
        username: cleanUsername,
        displayName: cleanUsername,
        passwordHash,
        emailVerified: false,
      })
      .where(eq(users.id, existing.id))
      .returning();

    const delivery = await dispatchVerificationCode(updated[0].id, normalizedEmail, cleanUsername);
    return { status: 'ok', email: normalizedEmail, username: cleanUsername, delivery };
  }

  const uid = `usr_${crypto.randomBytes(10).toString('hex')}`;
  const inserted = await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      username: cleanUsername,
      displayName: cleanUsername,
      passwordHash,
      emailVerified: false,
    })
    .returning();

  const delivery = await dispatchVerificationCode(inserted[0].id, normalizedEmail, cleanUsername);
  return { status: 'ok', email: normalizedEmail, username: cleanUsername, delivery };
}

export async function verifyUserEmailCode(input: {
  email: string;
  code: string;
}): Promise<
  | { status: 'ok'; token: string; user: AuthUser }
  | { status: 'error'; error: string }
> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanCode = input.code.trim();

  const userRows = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${normalizedEmail}`)
    .limit(1);

  const userRow = userRows[0];
  if (!userRow) {
    return { status: 'error', error: 'Account not found.' };
  }

  const verificationRows = await db
    .select()
    .from(emailVerifications)
    .where(
      and(
        eq(emailVerifications.userId, userRow.id),
        eq(emailVerifications.consumed, false),
      ),
    )
    .orderBy(desc(emailVerifications.createdAt))
    .limit(1);

  const record = verificationRows[0];
  if (!record) {
    return { status: 'error', error: 'No active verification code found. Request a new code.' };
  }

  if (record.expiresAt.getTime() < Date.now()) {
    return { status: 'error', error: 'Verification code expired. Request a new code.' };
  }

  if (record.attempts >= 5) {
    return { status: 'error', error: 'Too many invalid attempts. Request a new code.' };
  }

  const candidateHash = hashVerificationCode(normalizedEmail, cleanCode);
  const expectedBuf = Buffer.from(record.codeHash, 'hex');
  const candidateBuf = Buffer.from(candidateHash, 'hex');
  const match =
    expectedBuf.length === candidateBuf.length &&
    crypto.timingSafeEqual(expectedBuf, candidateBuf);

  if (!match) {
    await db
      .update(emailVerifications)
      .set({ attempts: record.attempts + 1 })
      .where(eq(emailVerifications.id, record.id));
    return { status: 'error', error: 'Invalid verification code.' };
  }

  await db
    .update(emailVerifications)
    .set({ consumed: true })
    .where(eq(emailVerifications.id, record.id));

  const updatedUsers = await db
    .update(users)
    .set({ emailVerified: true })
    .where(eq(users.id, userRow.id))
    .returning();

  const token = await createSessionForUser(userRow.id);
  return { status: 'ok', token, user: mapAuthUser(updatedUsers[0]) };
}

export async function resendVerificationCode(email: string): Promise<
  | { status: 'ok'; delivery: CodeDeliveryResult }
  | { status: 'rate_limited'; error: string }
  | { status: 'error'; error: string }
> {
  const normalizedEmail = email.trim().toLowerCase();
  const userRows = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${normalizedEmail}`)
    .limit(1);

  const userRow = userRows[0];
  if (!userRow) {
    return { status: 'error', error: 'No pending account found for that email.' };
  }
  if (userRow.emailVerified) {
    return { status: 'error', error: 'This email is already verified. You can sign in.' };
  }

  const latestRows = await db
    .select()
    .from(emailVerifications)
    .where(eq(emailVerifications.userId, userRow.id))
    .orderBy(desc(emailVerifications.createdAt))
    .limit(1);

  if (
    latestRows[0] &&
    Date.now() - latestRows[0].createdAt.getTime() < 15 * 1000
  ) {
    return { status: 'rate_limited', error: 'Please wait a few seconds before requesting another code.' };
  }

  const delivery = await dispatchVerificationCode(
    userRow.id,
    normalizedEmail,
    userRow.username || 'creator',
  );
  return { status: 'ok', delivery };
}

export async function loginWithPassword(input: {
  identifier: string;
  password: string;
}): Promise<
  | { status: 'ok'; token: string; user: AuthUser }
  | { status: 'verification_required'; email: string; delivery: CodeDeliveryResult }
  | { status: 'invalid'; error: string }
> {
  const identLower = input.identifier.trim().toLowerCase();
  if (!identLower || !input.password) {
    return { status: 'invalid', error: 'Enter your email/username and password.' };
  }

  const rows = await db
    .select()
    .from(users)
    .where(
      sql`lower(${users.email}) = ${identLower} OR lower(${users.username}) = ${identLower}`,
    )
    .limit(1);

  const userRow = rows[0];
  if (!userRow || !userRow.passwordHash) {
    return { status: 'invalid', error: 'Invalid email, username, or password.' };
  }

  const ok = await verifyPassword(input.password, userRow.passwordHash);
  if (!ok) {
    return { status: 'invalid', error: 'Invalid email, username, or password.' };
  }

  if (!userRow.emailVerified) {
    const delivery = await dispatchVerificationCode(
      userRow.id,
      userRow.email,
      userRow.username || 'creator',
    );
    return { status: 'verification_required', email: userRow.email, delivery };
  }

  const token = await createSessionForUser(userRow.id);
  return { status: 'ok', token, user: mapAuthUser(userRow) };
}
