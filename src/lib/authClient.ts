import type { AuthUser } from '../types/tier.ts';

// The session is persisted in localStorage so a page refresh does not log
// the user out. On load it is restored synchronously, then validated against
// /api/me in the background and cleared only if the server rejects it.
const SESSION_STORAGE_KEY = 'tierforge-auth-session';

interface StoredSession {
  token: string;
  user: AuthUser;
}

function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof parsed.token !== 'string' || !parsed.token) return null;
    if (!parsed.user || typeof parsed.user.username !== 'string') return null;
    return { token: parsed.token, user: parsed.user };
  } catch {
    return null;
  }
}

function storeSession(session: StoredSession | null): void {
  try {
    if (session) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Storage unavailable (private mode, quota). Session stays in memory.
  }
}

const restoredSession = loadStoredSession();
let memoryToken: string | null = restoredSession?.token ?? null;
let currentUser: AuthUser | null = restoredSession?.user ?? null;
const listeners = new Set<(user: AuthUser | null) => void>();

function notify() {
  for (const fn of listeners) {
    fn(currentUser);
  }
}

let validationStarted = false;

function validateRestoredSession(): void {
  if (validationStarted || !memoryToken) return;
  validationStarted = true;
  const token = memoryToken;
  fetch('/api/me', { headers: { Authorization: `Bearer ${token}` } })
    .then(async (res) => {
      // Only clear when the server says the session is actually invalid.
      // A network error or server hiccup must not log the user out.
      if (res.status === 401 || res.status === 403) {
        if (memoryToken === token) clearAuthSession();
        return;
      }
      if (!res.ok) return;
      const json = (await res.json().catch(() => null)) as { user?: AuthUser } | null;
      if (json?.user && memoryToken === token) {
        currentUser = json.user;
        storeSession({ token, user: json.user });
        notify();
      }
    })
    .catch(() => {
      // Offline or unreachable. Keep the restored session.
    });
}

export function subscribeAuth(listener: (user: AuthUser | null) => void): () => void {
  listeners.add(listener);
  listener(currentUser);
  validateRestoredSession();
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
  storeSession({ token, user });
  notify();
}

export function clearAuthSession(): void {
  memoryToken = null;
  currentUser = null;
  storeSession(null);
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

function clearSessionIfRejected(res: Response, tokenUsed: string | null): Response {
  if ((res.status === 401 || res.status === 403) && tokenUsed && memoryToken === tokenUsed) {
    clearAuthSession();
  }
  return res;
}

export async function optionalAuthFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const tokenUsed = memoryToken;
  if (tokenUsed) {
    headers.set('Authorization', `Bearer ${tokenUsed}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return clearSessionIfRejected(await fetch(input, { ...init, headers }), tokenUsed);
}

export async function authFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  if (!memoryToken) {
    throw new Error('Please sign in first.');
  }
  const headers = new Headers(init.headers);
  const tokenUsed = memoryToken;
  headers.set('Authorization', `Bearer ${tokenUsed}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return clearSessionIfRejected(await fetch(input, { ...init, headers }), tokenUsed);
}
