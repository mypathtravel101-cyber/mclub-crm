import { useAppStore } from '@/store/app';

const TOKEN_KEY = 'mclub_crm_token';
let tokenPromise: Promise<string | null> | null = null;

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
}

/**
 * Ensure we have a valid token. If not, auto-login as admin.
 * Returns the token string or null.
 */
async function ensureToken(): Promise<string | null> {
  const existing = getToken();
  if (existing) return existing;

  // Prevent concurrent login requests
  if (tokenPromise) return tokenPromise;

  tokenPromise = (async () => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@mclub.com', password: 'demo123' }),
      });
      const data = await res.json();
      if (data.token && data.user) {
        setToken(data.token);
        // Also update the store user if not set
        const store = useAppStore.getState();
        if (!store.user) {
          store.setUser({ id: data.user.id, email: data.user.email, name: data.user.name, role: data.user.role });
        }
        return data.token;
      }
      return null;
    } catch {
      return null;
    } finally {
      tokenPromise = null;
    }
  })();

  return tokenPromise;
}

export async function fetchWithAuth<T = unknown>(url: string, options?: RequestInit): Promise<T> {
  // Ensure we have a token before making the request
  const token = await ensureToken();

  const isFormData = options?.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(options?.headers as Record<string, string> || {}),
  };
  return fetch(url, {
    ...options,
    headers,
  }).then(async (res) => {
    if (res.status === 401) {
      // Token expired — try to re-login once
      const newToken = await (async () => {
        removeToken();
        const store = useAppStore.getState();
        const savedUser = store.user;
        try {
          const loginRes = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'admin@mclub.com', password: 'demo123' }),
          });
          const loginData = await loginRes.json();
          if (loginData.token) {
            setToken(loginData.token);
            if (!store.user) {
              store.setUser({ id: loginData.user.id, email: loginData.user.email, name: loginData.user.name, role: loginData.user.role });
            }
            return loginData.token;
          }
        } catch {}
        // If re-login fails, restore user so we don't go to login page
        if (savedUser) store.setUser(savedUser);
        return null;
      })();

      if (newToken) {
        // Retry the original request with new token
        const retryHeaders: Record<string, string> = {
          Authorization: `Bearer ${newToken}`,
          ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
          ...(options?.headers as Record<string, string> || {}),
        };
        const retryRes = await fetch(url, { ...options, headers: retryHeaders });
        const data = await retryRes.json();
        if (!retryRes.ok) throw new Error(data.error || '操作失敗');
        return data as T;
      }

      throw new Error('操作失敗');
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '操作失敗');
    return data as T;
  });
}