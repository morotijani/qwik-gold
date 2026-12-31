// src/lib/api.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import {
  clearAllCache,
  enqueueOfflineMutation,
  generateClientTxId,
  isQueueableEndpoint,
  OfflineQueueItem,
  readCache,
  saveCache,
} from './offlineSync';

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
  BIOMETRIC_LOCK: 'qwik_gold_biometric_lock',
};

export class NetworkOfflineError extends Error {
  public readonly isNetworkError = true;
  constructor(message: string) {
    super(message);
    this.name = 'NetworkOfflineError';
  }
}

class ApiClient {
  public baseUrl: string = DEFAULT_API_URL;
  public token: string | null = null;
  public currentUserName: string | null = null;
  private onUnauthorized: (() => void) | null = null;
  private onNetworkStatus: ((online: boolean) => void) | null = null;
  private onOfflineQueued: ((item: OfflineQueueItem) => void) | null = null;

  public setCurrentUserName(name: string | null) {
    this.currentUserName = name;
  }

  public setUnauthorizedHandler(cb: () => void) {
    this.onUnauthorized = cb;
  }

  public setNetworkStatusHandler(cb: (online: boolean) => void) {
    this.onNetworkStatus = cb;
  }

  public setOfflineQueuedHandler(cb: (item: OfflineQueueItem) => void) {
    this.onOfflineQueued = cb;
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
    if (cleaned !== this.baseUrl) {
      await clearAllCache();
    }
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

  public async rawRequest<T = any>(
    endpoint: string,
    method: 'GET' | 'POST' | 'PUT' = 'GET',
    body?: Record<string, any>,
    timeoutMs = 12000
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
        throw new NetworkOfflineError(
          `Connection timed out (${this.baseUrl}). Check internet or server connection.`
        );
      }
      throw new NetworkOfflineError(err?.message || `Network unreachable (${this.baseUrl})`);
    }
    clearTimeout(timer);

    // Reaching the server proves network connectivity is back
    this.onNetworkStatus?.(true);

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

  /**
   * Offline-first GET: fetches fresh data online and caches it;
   * automatically falls back to local cache when offline.
   */
  public async get<T = any>(endpoint: string, timeoutMs = 10000): Promise<T> {
    try {
      const data = await this.rawRequest<T>(endpoint, 'GET', undefined, timeoutMs);
      saveCache(endpoint, data).catch(() => {});
      return data;
    } catch (err: any) {
      if (err instanceof NetworkOfflineError) {
        this.onNetworkStatus?.(false);
        const cached = await readCache<T>(endpoint);
        if (cached) {
          return cached.data;
        }
        throw new Error('Offline — this screen has not been cached yet. Connect once to load.');
      }
      throw err;
    }
  }

  /**
   * Direct POST to server (used by Sync Engine so queued items are never re-queued).
   */
  public postDirect<T = any>(endpoint: string, body?: Record<string, any>, timeoutMs = 12000): Promise<T> {
    return this.rawRequest<T>(endpoint, 'POST', body, timeoutMs);
  }

  /**
   * Offline-capable POST: attaches a unique client_tx_id before the first live attempt
   * so flaky-network retries are 100% duplicate-proof on the PHP server.
   */
  public async post<T = any>(endpoint: string, body?: Record<string, any>, timeoutMs = 12000): Promise<T> {
    const queueable = isQueueableEndpoint(endpoint);
    const payload =
      queueable
        ? {
            ...(body || {}),
            client_tx_id:
              typeof body?.client_tx_id === 'string' && body.client_tx_id.trim()
                ? body.client_tx_id.trim()
                : generateClientTxId(),
          }
        : body;

    try {
      return await this.postDirect<T>(endpoint, payload, timeoutMs);
    } catch (err: any) {
      if (err instanceof NetworkOfflineError) {
        this.onNetworkStatus?.(false);
        if (queueable) {
          const { item, syntheticResponse } = await enqueueOfflineMutation<T>(
            endpoint,
            payload || {},
            this.currentUserName
          );
          this.onOfflineQueued?.(item);
          return syntheticResponse;
        }
      }
      throw err;
    }
  }

  public async testConnection(urlToTest?: string): Promise<boolean> {
    const base = (urlToTest || this.baseUrl).trim().replace(/\/+$/, '');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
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
