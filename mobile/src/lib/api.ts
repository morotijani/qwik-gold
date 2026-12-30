// src/lib/api.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

export const DEFAULT_API_URL = 'https://gold.mukhlisfarhantrading.com/api';

/**
 * Automatically detects the dev machine's LAN IP from Expo Go's hostUri
 * (e.g. "192.168.0.105:8081" -> "http://192.168.0.105/qwik-gold/api").
 */
export function getDetectedLocalApiUrl(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost ||
    (Constants as any).manifest?.debuggerHost;
  if (!hostUri || typeof hostUri !== 'string') return null;
  const host = hostUri.split(':')[0]?.trim();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.exp.direct')) {
    return null;
  }
  return `http://${host}/qwik-gold/api`;
}

export const STORAGE_KEYS = {
  TOKEN: 'qwik_gold_token',
  USER: 'qwik_gold_user',
  SETTINGS: 'qwik_gold_settings',
  API_URL: 'qwik_gold_api_url',
  ONBOARDING_DONE: 'qwik_gold_onboarding_done',
};

class ApiClient {
  public baseUrl: string = DEFAULT_API_URL;
  public token: string | null = null;
  private onUnauthorized: (() => void) | null = null;

  public setUnauthorizedHandler(cb: () => void) {
    this.onUnauthorized = cb;
  }

  public async hydrate(): Promise<void> {
    const [savedUrl, savedToken] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS.API_URL),
      AsyncStorage.getItem(STORAGE_KEYS.TOKEN),
    ]);
    if (savedUrl && savedUrl.trim()) {
      this.baseUrl = savedUrl.replace(/\/+$/, '');
    }
    this.token = savedToken;
  }

  public async setBaseUrl(url: string): Promise<void> {
    const cleaned = url.trim().replace(/\/+$/, '') || DEFAULT_API_URL;
    this.baseUrl = cleaned;
    await AsyncStorage.setItem(STORAGE_KEYS.API_URL, cleaned);
  }

  public async setToken(token: string | null): Promise<void> {
    this.token = token;
    if (token) {
      await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, token);
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.TOKEN);
    }
  }

  public getSiteOrigin(): string {
    return this.baseUrl.replace(/\/api$/i, '');
  }

  public resolveAssetUrl(path?: string | null): string | null {
    if (!path || !path.trim()) return null;
    if (/^https?:\/\//i.test(path) || path.startsWith('data:')) return path;
    const cleanPath = path.replace(/^\/+/, '');
    return `${this.getSiteOrigin()}/${cleanPath}`;
  }

  public async request<T = any>(
    endpoint: string,
    method: 'GET' | 'POST' | 'PUT' = 'GET',
    body?: Record<string, any>,
    timeoutMs = 15000
  ): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (err: any) {
      clearTimeout(timer);
      if (err?.name === 'AbortError') {
        throw new Error(`Connection timed out (${this.baseUrl}). Verify the server IP, Wi-Fi, or Windows Firewall.`);
      }
      throw new Error(err?.message || `Network error reaching ${this.baseUrl}`);
    }
    clearTimeout(timer);

    if (res.status === 401) {
      await this.setToken(null);
      await AsyncStorage.removeItem(STORAGE_KEYS.USER);
      if (this.onUnauthorized) this.onUnauthorized();
      throw new Error('Session expired or unauthorized. Please sign in again.');
    }

    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(`Server returned invalid response (${res.status}). Check API URL.`);
    }

    if (!res.ok || json.status === 'error') {
      throw new Error(json.message || `API Error (${res.status})`);
    }

    return json.data as T;
  }

  public get<T = any>(endpoint: string, timeoutMs = 15000): Promise<T> {
    return this.request<T>(endpoint, 'GET', undefined, timeoutMs);
  }

  public post<T = any>(endpoint: string, body?: Record<string, any>, timeoutMs = 15000): Promise<T> {
    return this.request<T>(endpoint, 'POST', body, timeoutMs);
  }

  public async testConnection(urlToTest?: string): Promise<boolean> {
    const base = (urlToTest || this.baseUrl).trim().replace(/\/+$/, '');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${base}/settings/get.php`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return false;
      const json = await res.json();
      return json?.status === 'success';
    } catch {
      clearTimeout(timer);
      return false;
    }
  }

  public async postForm<T = any>(endpoint: string, formData: FormData): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: formData,
    });

    if (res.status === 401) {
      await this.setToken(null);
      await AsyncStorage.removeItem(STORAGE_KEYS.USER);
      if (this.onUnauthorized) this.onUnauthorized();
      throw new Error('Session expired or unauthorized. Please sign in again.');
    }

    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(`Upload failed (${res.status}).`);
    }

    if (!res.ok || json.status === 'error') {
      throw new Error(json.message || `Upload error (${res.status})`);
    }

    return json.data as T;
  }
}

export const api = new ApiClient();
