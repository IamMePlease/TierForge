import type { AuthUser } from '../types/tier.ts';

// Held strictly in JS memory (never stored in localStorage or sessionStorage)
let memoryToken: string | null = null;
let currentUser: AuthUser | null = null;
const listeners = new Set<(user: AuthUser | null) => void>();

function notify() {
  for (const fn of listeners) {
    fn(currentUser);
  }
}

export function subscribeAuth(listener: (user: AuthUser | null) => void): () => void {
  listeners.add(listener);
  listener(currentUser);
  return () => {
    listeners.delete(listener);
  };
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function getCurrentAuthUser(): AuthUser | null {
  return currentUser;
}

export function setAuthSession(token: string, user: AuthUser): void {
  memoryToken = token;
  currentUser = user;
  notify();
}

export function clearAuthSession(): void {
  memoryToken = null;
  currentUser = null;
  notify();
}

export async function logoutAccount(): Promise<void> {
  const token = memoryToken;
  clearAuthSession();
  if (token) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // ignore network error on logout
    }
  }
}

export async function optionalAuthFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export async function authFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  if (!memoryToken) {
    throw new Error('Please sign in first.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${memoryToken}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
