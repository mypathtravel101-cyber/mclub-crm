import { useAppStore } from '@/store/app';

const TOKEN_KEY = 'mclub_crm_token';
const COOKIE_KEY = 'mclub_token';
let tokenPromise: Promise<string | null> | null = null;

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
  return match ? match[2] : null;
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  // First try localStorage, then cookie
  return localStorage.getItem(TOKEN_KEY) || getCookie(COOKIE_KEY);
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
 * Ensure we have a valid token. Checks localStorage first, then cookie,
 * then tries to get one from the auto-token endpoint.
 */
async function ensureToken(): Promise<string | null> {
  const existing = getToken();
  if (existing) return existing;

  // Prevent concurrent login requests
  if (tokenPromise) return tokenPromise;

  tokenPromise = (async () => {
    try {
      // Try the auto-token GET endpoint
      const res = await fetch('/api/auth/auto-token');
      const data = await res.json();
      if (data.token) {
        setToken(data.token);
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
      // Token expired — try to get a new token
      const newToken = await (async () => {
        removeToken();
        try {
          const tokenRes = await fetch('/api/auth/auto-token');
          const tokenData = await tokenRes.json();
          if (tokenData.token) {
            setToken(tokenData.token);
            return tokenData.token;
          }
        } catch {}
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