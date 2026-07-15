// Centralised API helper used by all pages
const BASE = '';

export function getToken(): string {
  return localStorage.getItem('token') ?? '';
}

export function authHeaders(): HeadersInit {
  return { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/json' };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    ...init,
    headers: { ...authHeaders(), ...(init?.headers ?? {}) },
  });
  const text = await res.text();
  if (!text) throw new Error('No response from server. Is the backend running?');
  const data = JSON.parse(text);
  if (!res.ok) throw new Error(data.message ?? `Request failed: ${res.status}`);
  return data as T;
}

export const api = {
  get:   <T>(url: string)                 => request<T>(url),
  post:  <T>(url: string, body?: unknown) => request<T>(url, { method: 'POST',  body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(url: string, body?: unknown) => request<T>(url, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  del:   <T>(url: string)                 => request<T>(url, { method: 'DELETE' }),
};
