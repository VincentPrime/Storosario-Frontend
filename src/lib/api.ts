import axios, { AxiosError } from 'axios';
import type { ApiEnvelope } from './types';

const TOKEN_KEY = 'srcdc.token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const BRANCH_KEY = 'srcdc.branch';

/** Branch the superadmin is currently working in (sent as X-Branch; the backend ignores it for other roles). */
export const branchStore = {
  get: () => localStorage.getItem(BRANCH_KEY),
  set: (c: string) => localStorage.setItem(BRANCH_KEY, c),
  clear: () => localStorage.removeItem(BRANCH_KEY),
};

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api',
  timeout: 20000,
});

http.interceptors.request.use((config) => {
  const t = tokenStore.get();
  if (t) config.headers.Authorization = `Bearer ${t}`;
  const b = branchStore.get();
  if (b) config.headers['X-Branch'] = b;
  return config;
});

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

http.interceptors.response.use(
  (r) => r,
  (err: AxiosError<ApiEnvelope<unknown>>) => {
    const isLogin = err.config?.url?.includes('/login');
    if (err.response?.status === 401 && !isLogin) onUnauthorized?.();
    return Promise.reject(err);
  },
);

/** Turns any thrown error into a readable message (includes zod field errors from the backend). */
export function errorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) return 'Cannot reach the server. Check that the backend is running.';
    const body = err.response.data as ApiEnvelope<unknown> | undefined;
    const base = body?.message ?? err.message;
    const d = body?.details;
    if (d && typeof d === 'object' && !Array.isArray(d)) {
      const parts = Object.entries(d as Record<string, string[]>)
        .filter(([, v]) => Array.isArray(v) && v.length)
        .map(([k, v]) => `${k}: ${v.join(', ')}`);
      if (parts.length) return `${base} (${parts.join('; ')})`;
    }
    return base;
  }
  return err instanceof Error ? err.message : 'Something went wrong';
}

type Params = Record<string, string | number | boolean | undefined | null>;
const clean = (p?: Params) =>
  p ? Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== '')) : undefined;

export const api = {
  get: async <T>(url: string, params?: Params) => (await http.get<ApiEnvelope<T>>(url, { params: clean(params) })).data.data,
  post: async <T>(url: string, body?: unknown) => (await http.post<ApiEnvelope<T>>(url, body ?? {})).data.data,
  put: async <T>(url: string, body?: unknown) => (await http.put<ApiEnvelope<T>>(url, body)).data.data,
  patch: async <T>(url: string, body?: unknown) => (await http.patch<ApiEnvelope<T>>(url, body)).data.data,
  del: async <T>(url: string) => (await http.delete<ApiEnvelope<T>>(url)).data.data,
};

export const PAGE_SIZE = 20;
