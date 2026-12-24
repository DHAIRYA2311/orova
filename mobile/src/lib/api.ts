import Axios from 'axios';
import * as SecureStore from 'expo-secure-store';

export const DEFAULT_API_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://orova-lu3n.onrender.com'
).replace(/\/+$/, '');

const TOKEN_STORE_KEY = 'orova_admin_token';
const USER_STORE_KEY = 'orova_admin_user';
const API_URL_STORE_KEY = 'orova_admin_api_url';
const BRAND_STORE_KEY = 'orova_admin_brand_cache';

export interface CachedBrandData {
  brand_name?: string;
  brand_tagline?: string;
  logo_url?: string;
}

let currentApiUrl = DEFAULT_API_URL;
let currentToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export const api = Axios.create({
  baseURL: currentApiUrl,
  timeout: 25000,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

api.interceptors.request.use((config) => {
  config.baseURL = currentApiUrl;
  if (currentToken) {
    config.headers.Authorization = `Bearer ${currentToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl = String(error?.config?.url || '');
    if (
      status === 401 &&
      !reqUrl.includes('/api/login') &&
      !reqUrl.includes('/api/auth/code-login') &&
      onUnauthorizedCallback
    ) {
      onUnauthorizedCallback();
    }
    return Promise.reject(error);
  }
);

export function getApiBaseUrl(): string {
  return currentApiUrl;
}

export function getAuthToken(): string | null {
  return currentToken;
}

export function setOnUnauthorized(cb: (() => void) | null) {
  onUnauthorizedCallback = cb;
}

export async function loadStoredSession(): Promise<{
  token: string | null;
  userJson: string | null;
  apiUrl: string;
}> {
  const [token, userJson, savedUrl] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_STORE_KEY),
    SecureStore.getItemAsync(USER_STORE_KEY),
    SecureStore.getItemAsync(API_URL_STORE_KEY),
  ]);
  currentApiUrl = (savedUrl || DEFAULT_API_URL).replace(/\/+$/, '');
  currentToken = token || null;
  return { token: currentToken, userJson, apiUrl: currentApiUrl };
}

export async function persistSession(token: string, user: any) {
  currentToken = token;
  await Promise.all([
    SecureStore.setItemAsync(TOKEN_STORE_KEY, token),
    SecureStore.setItemAsync(USER_STORE_KEY, JSON.stringify(user)),
  ]);
}

export async function clearStoredSession() {
  currentToken = null;
  await Promise.all([
    SecureStore.deleteItemAsync(TOKEN_STORE_KEY),
    SecureStore.deleteItemAsync(USER_STORE_KEY),
  ]);
}

export async function updateServerUrl(nextUrl: string): Promise<string> {
  const normalized = nextUrl.trim().replace(/\/+$/, '') || DEFAULT_API_URL;
  currentApiUrl = normalized;
  await SecureStore.setItemAsync(API_URL_STORE_KEY, normalized);
  return normalized;
}

export async function loadCachedBrand(): Promise<CachedBrandData | null> {
  try {
    const raw = await SecureStore.getItemAsync(BRAND_STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveCachedBrand(data: CachedBrandData | null | undefined): Promise<void> {
  if (!data || typeof data !== 'object') return;
  try {
    const payload: CachedBrandData = {
      brand_name: typeof data.brand_name === 'string' ? data.brand_name : undefined,
      brand_tagline: typeof data.brand_tagline === 'string' ? data.brand_tagline : undefined,
      logo_url: typeof data.logo_url === 'string' ? data.logo_url : undefined,
    };
    await SecureStore.setItemAsync(BRAND_STORE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or serialization errors
  }
}
