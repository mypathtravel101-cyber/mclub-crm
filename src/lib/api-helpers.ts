import { useAppStore } from '@/store/app';

const TOKEN_KEY = 'mclub_crm_token';
const COOKIE_KEY = 'mclub_token';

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

export async function fetchWithAuth<T = unknown>(url: string, options?: RequestInit): Promise<T> {
  const token = getToken();

  const isFormData = options?.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(options?.headers as Record<string, string> || {}),
  };
  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    // Token expired or invalid — redirect to login
    removeToken();
    if (typeof window !== 'undefined') {
      const store = (await import('@/store/app')).useAppStore.getState();
      store.setUser(null);
      window.location.href = '/login';
    }
    throw new Error('登入已過期，請重新登入');
  }

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || '操作失敗');
  return data as T;
}