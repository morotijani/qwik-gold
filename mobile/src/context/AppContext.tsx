// src/context/AppContext.tsx
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { api, DEFAULT_API_URL, NetworkOfflineError, STORAGE_KEYS } from '../lib/api';
import {
  clearAllCache,
  loadLastSyncedAt,
  loadOfflineQueue,
  OfflineQueueItem,
  remapTempCustomerIdInQueue,
  saveLastSyncedAt,
  saveOfflineQueue,
} from '../lib/offlineSync';
import { AuthUser, CalculationFormula, GoldType, SystemSettings } from '../types';

export const DEFAULT_SETTINGS: SystemSettings = {
  purity_discount_percent: 0.7,
  calculation_formula: 'mayrocy',
  company_name: 'Qwik Gold',
  company_tagline: 'Enterprise Precious Metals Ledger',
  company_address: 'Accra Gold Market, Greater Accra, Ghana',
  company_phone: '+233 24 123 4567',
  company_email: 'info@qwikgold.com',
  company_website: 'https://qwikgold.com',
  company_currency: 'GHS',
  company_logo: 'assets/img/logo.png',
  company_receipt_footer: 'Thank you for doing business with Qwik Gold!',
};

export interface PurchasePrefill {
  goldType: GoldType;
  grams: string;
  volume?: string;
  pricePerPound?: string;
  pricePerBlade?: string;
}

export interface SyncRunResult {
  synced: number;
  failed: number;
  remaining: number;
}

interface AppContextValue {
  isReady: boolean;
  hasSeenOnboarding: boolean;
  completeOnboarding: () => Promise<void>;
  user: AuthUser | null;
  settings: SystemSettings;
  apiUrl: string;
  isAdmin: boolean;
  isStaff: boolean;
  isSalesperson: boolean;
  purchasePrefill: PurchasePrefill | null;
  setPurchasePrefill: (prefill: PurchasePrefill | null) => void;
  login: (username: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  updateLocalUser: (u: AuthUser) => Promise<void>;
  refreshSettings: () => Promise<SystemSettings>;
  applySettings: (next: Partial<SystemSettings>) => Promise<void>;
  updateApiUrl: (url: string) => Promise<void>;
  toast: { message: string; type: 'success' | 'error' | 'info' } | null;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;

  // Offline & Sync Engine
  isOffline: boolean;
  isSyncing: boolean;
  offlineQueue: OfflineQueueItem[];
  pendingCount: number;
  failedCount: number;
  lastSyncedAt: string | null;
  syncNow: (includeFailed?: boolean) => Promise<SyncRunResult>;
  preloadForOffline: () => Promise<number>;
  retryQueueItem: (id: string) => Promise<void>;
  discardQueueItem: (id: string) => Promise<void>;

  // Biometric App Lock
  biometricAvailable: boolean;
  biometricLabel: string;
  biometricEnabled: boolean;
  isAppLocked: boolean;
  setBiometricEnabled: (enabled: boolean) => Promise<boolean>;
  unlockApp: () => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [apiUrl, setApiUrlState] = useState<string>(DEFAULT_API_URL);
  const [purchasePrefill, setPurchasePrefill] = useState<PurchasePrefill | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const [isOffline, setIsOffline] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState('Biometric Lock');
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [isAppLocked, setIsAppLocked] = useState(false);

  const syncingLockRef = useRef(false);
  const userRef = useRef<AuthUser | null>(null);
  userRef.current = user;
  const biometricEnabledRef = useRef(false);
  biometricEnabledRef.current = biometricEnabled;
  const isAuthenticatingRef = useRef(false);
  const prevAppStateRef = useRef<string>(AppState.currentState || 'active');

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const applySettings = useCallback(async (next: Partial<SystemSettings>) => {
    setSettings((prev) => {
      const merged: SystemSettings = {
        ...prev,
        ...next,
        purity_discount_percent:
          next.purity_discount_percent !== undefined
            ? Number(next.purity_discount_percent)
            : prev.purity_discount_percent,
        calculation_formula:
          next.calculation_formula === 'nwdgc' || next.calculation_formula === 'mayrocy'
            ? (next.calculation_formula as CalculationFormula)
            : prev.calculation_formula,
      };
      AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(merged)).catch(() => {});
      return merged;
    });
  }, []);

  const refreshSettings = useCallback(async (): Promise<SystemSettings> => {
    try {
      const data = await api.get<Partial<SystemSettings>>('/settings/get.php', 6000);
      if (data) {
        const merged: SystemSettings = {
          ...DEFAULT_SETTINGS,
          ...data,
          purity_discount_percent:
            data.purity_discount_percent !== undefined ? Number(data.purity_discount_percent) : 0.7,
          calculation_formula: data.calculation_formula === 'nwdgc' ? 'nwdgc' : 'mayrocy',
        };
        setSettings(merged);
        await AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(merged));
        return merged;
      }
    } catch {
      // Fallback to cached/default settings
    }
    return settings;
  }, [settings]);

  const preloadForOffline = useCallback(async (): Promise<number> => {
    const activeUser = userRef.current;
    if (!activeUser) return 0;

    const endpoints = [
      '/settings/get.php',
      '/capital/balance.php',
      '/customers/list.php',
      '/purchases/list.php',
      '/expenses/list.php?status=active&limit=100',
    ];
    if (activeUser.role !== 'salesperson') {
      endpoints.push(
        '/vault/status.php',
        '/ledger/history.php?limit=6',
        '/ledger/history.php?limit=100',
        '/loans/list.php',
        '/ledger/vault_stats.php',
        '/ledger/sold_gold.php?limit=25'
      );
    }
    if (activeUser.role === 'admin') {
      endpoints.push('/logs/view.php?limit=120');
    }

    let okCount = 0;
    await Promise.all(
      endpoints.map(async (ep) => {
        try {
          await api.get(ep, 8000);
          okCount++;
        } catch {
          // ignore individual failure
        }
      })
    );
    return okCount;
  }, []);

  const syncNow = useCallback(
    async (includeFailed = false): Promise<SyncRunResult> => {
      if (syncingLockRef.current || !api.token) {
        const current = await loadOfflineQueue();
        return { synced: 0, failed: 0, remaining: current.length };
      }

      let queue = await loadOfflineQueue();
      const candidates = queue.filter((q) => q.status === 'pending' || (includeFailed && q.status === 'failed'));
      if (candidates.length === 0) {
        return { synced: 0, failed: 0, remaining: queue.length };
      }

      syncingLockRef.current = true;
      setIsSyncing(true);

      let synced = 0;
      let failed = 0;

      try {
        // Process strictly in FIFO order so ledger balances and temp customer IDs stay accurate
        let i = 0;
        while (i < queue.length) {
          const currentItem = queue[i];
          if (currentItem.status === 'failed' && !includeFailed) {
            i++;
            continue;
          }

          // Mark syncing
          queue[i] = { ...currentItem, status: 'syncing', attempts: currentItem.attempts + 1 };
          setOfflineQueue([...queue]);

          try {
            const res = await api.postDirect<any>(currentItem.endpoint, currentItem.payload, 15000);
            setIsOffline(false);

            // Remove synced item from queue
            queue.splice(i, 1);

            // If this created a customer offline, remap its temporary negative ID in later queued items
            if (currentItem.endpoint === '/customers/create.php' && currentItem.tempId && res?.customer_id) {
              queue = remapTempCustomerIdInQueue(queue, currentItem.tempId, Number(res.customer_id));
            }

            await saveOfflineQueue(queue);
            setOfflineQueue([...queue]);
            synced++;
          } catch (err: any) {
            if (err instanceof NetworkOfflineError) {
              // Lost connection mid-sync: revert item to pending and stop until back online
              queue[i] = { ...currentItem, status: 'pending' };
              await saveOfflineQueue(queue);
              setOfflineQueue([...queue]);
              setIsOffline(true);
              break;
            } else {
              // Real server validation error (e.g. insufficient balance or duplicate): flag for review
              queue[i] = {
                ...currentItem,
                status: 'failed',
                lastError: err?.message || 'Server rejected this record',
              };
              await saveOfflineQueue(queue);
              setOfflineQueue([...queue]);
              failed++;
              i++;
            }
          }
        }

        if (synced > 0) {
          const nowIso = new Date().toISOString();
          await saveLastSyncedAt(nowIso);
          setLastSyncedAt(nowIso);
          // Refresh local cache from authoritative online server
          preloadForOffline().catch(() => {});
          showToast(
            `Synced ${synced} offline ${synced === 1 ? 'record' : 'records'} to online server!`,
            'success'
          );
        }
      } finally {
        syncingLockRef.current = false;
        setIsSyncing(false);
      }

      return { synced, failed, remaining: queue.length };
    },
    [preloadForOffline, showToast]
  );

  const retryQueueItem = useCallback(
    async (id: string) => {
      const queue = await loadOfflineQueue();
      const updated = queue.map((item) =>
        item.id === id ? { ...item, status: 'pending' as const, lastError: null } : item
      );
      await saveOfflineQueue(updated);
      setOfflineQueue(updated);
      await syncNow(false);
    },
    [syncNow]
  );

  const discardQueueItem = useCallback(async (id: string) => {
    const queue = await loadOfflineQueue();
    const updated = queue.filter((item) => item.id !== id);
    await saveOfflineQueue(updated);
    setOfflineQueue(updated);
  }, []);

  const completeOnboarding = useCallback(async () => {
    setHasSeenOnboarding(true);
    await AsyncStorage.setItem(STORAGE_KEYS.ONBOARDING_DONE, '1').catch(() => {});
  }, []);

  const logout = useCallback(async () => {
    await api.setToken(null);
    api.setCurrentUserName(null);
    await AsyncStorage.removeItem(STORAGE_KEYS.USER);
    await clearAllCache();
    setIsAppLocked(false);
    setUser(null);
  }, []);

  const unlockApp = useCallback(async (): Promise<boolean> => {
    if (isAuthenticatingRef.current) return false;
    isAuthenticatingRef.current = true;
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: `Unlock ${settings.company_name || 'Qwik Gold'}`,
        fallbackLabel: 'Use Passcode',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });
      if (result.success) {
        setIsAppLocked(false);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      // Short cooldown so iOS Face ID sheet dismissal doesn't re-trigger lock
      setTimeout(() => {
        isAuthenticatingRef.current = false;
      }, 600);
    }
  }, [settings.company_name]);

  const setBiometricEnabled = useCallback(
    async (enabled: boolean): Promise<boolean> => {
      if (enabled) {
        const hasHw = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        if (!hasHw || !enrolled) {
          showToast('Enable Face ID or Fingerprint in your phone settings first.', 'error');
          return false;
        }
        isAuthenticatingRef.current = true;
        try {
          const auth = await LocalAuthentication.authenticateAsync({
            promptMessage: `Enable ${biometricLabel} for Qwik Gold`,
            fallbackLabel: 'Use Passcode',
            disableDeviceFallback: false,
          });
          if (!auth.success) {
            showToast('Verification cancelled.', 'info');
            return false;
          }
        } finally {
          setTimeout(() => {
            isAuthenticatingRef.current = false;
          }, 600);
        }
      }

      setBiometricEnabledState(enabled);
      await AsyncStorage.setItem(STORAGE_KEYS.BIOMETRIC_LOCK, enabled ? '1' : '0').catch(() => {});
      showToast(
        enabled ? `${biometricLabel} app lock enabled` : `${biometricLabel} app lock disabled`,
        'success'
      );
      return true;
    },
    [biometricLabel, showToast]
  );

  useEffect(() => {
    api.setUnauthorizedHandler(() => {
      setUser(null);
      showToast('Session expired. Please sign in again.', 'error');
    });

    api.setNetworkStatusHandler((online) => {
      setIsOffline((prev) => {
        if (prev && online) {
          // Transitioned offline -> online: flush pending offline records automatically
          setTimeout(() => {
            syncNow(false).catch(() => {});
          }, 300);
        }
        return !online;
      });
    });

    api.setOfflineQueuedHandler((item) => {
      setOfflineQueue((prev) => [...prev, item]);
      setIsOffline(true);
      showToast('No internet — saved offline. Will auto-sync when online.', 'info');
    });

    (async () => {
      try {
        await api.hydrate();
        setApiUrlState(api.baseUrl);

        const [savedUser, savedSettings, savedOnboarding, savedQueue, savedSyncTime, savedBiometric] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.USER),
          AsyncStorage.getItem(STORAGE_KEYS.SETTINGS),
          AsyncStorage.getItem(STORAGE_KEYS.ONBOARDING_DONE),
          loadOfflineQueue(),
          loadLastSyncedAt(),
          AsyncStorage.getItem(STORAGE_KEYS.BIOMETRIC_LOCK),
        ]);

        // Detect device biometric capability (Face ID / Fingerprint)
        try {
          const [hasHw, enrolled, types] = await Promise.all([
            LocalAuthentication.hasHardwareAsync(),
            LocalAuthentication.isEnrolledAsync(),
            LocalAuthentication.supportedAuthenticationTypesAsync(),
          ]);
          const available = hasHw && enrolled;
          setBiometricAvailable(available);
          if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
            setBiometricLabel(Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock');
          } else if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
            setBiometricLabel(Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint');
          } else {
            setBiometricLabel('Biometric Lock');
          }

          const enabled = savedBiometric === '1' && available;
          setBiometricEnabledState(enabled);
          if (enabled && api.token && savedUser) {
            setIsAppLocked(true);
          }
        } catch {
          setBiometricAvailable(false);
        }

        if (savedOnboarding === '1') {
          setHasSeenOnboarding(true);
        }

        // Recover any items left in 'syncing' state if app was force-closed mid-sync
        const cleanedQueue = savedQueue.map((q) =>
          q.status === 'syncing' ? { ...q, status: 'pending' as const } : q
        );
        setOfflineQueue(cleanedQueue);
        setLastSyncedAt(savedSyncTime);

        if (savedSettings) {
          try {
            const parsed = JSON.parse(savedSettings);
            setSettings({ ...DEFAULT_SETTINGS, ...parsed });
          } catch {}
        }

        if (api.token && savedUser) {
          try {
            const parsedUser = JSON.parse(savedUser);
            setUser(parsedUser);
            api.setCurrentUserName(parsedUser?.name || null);
          } catch {}
        }
      } finally {
        setIsReady(true);
      }

      refreshSettings().catch(() => {});
    })();
  }, []);

  // Auto-sync + biometric lock on app resume from background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prevState = prevAppStateRef.current;
      prevAppStateRef.current = nextState;

      if (prevState === 'background' && nextState === 'active' && userRef.current) {
        if (biometricEnabledRef.current && !isAuthenticatingRef.current) {
          setIsAppLocked(true);
        }
        api.testConnection().then((online) => {
          setIsOffline(!online);
          if (online) {
            syncNow(false).catch(() => {});
          }
        });
      }
    });
    return () => sub.remove();
  }, [syncNow]);

  const pendingCount = offlineQueue.filter((q) => q.status === 'pending' || q.status === 'syncing').length;
  const failedCount = offlineQueue.filter((q) => q.status === 'failed').length;

  // Periodic background connectivity check ONLY while offline or when pending items exist
  useEffect(() => {
    if (!user || (!isOffline && pendingCount === 0)) return;
    const interval = setInterval(async () => {
      if (syncingLockRef.current) return;
      const online = await api.testConnection();
      setIsOffline(!online);
      if (online && pendingCount > 0) {
        syncNow(false).catch(() => {});
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [user, isOffline, pendingCount, syncNow]);

  const login = useCallback(
    async (username: string, password: string): Promise<AuthUser> => {
      const data = await api.postDirect<{ token: string; user: AuthUser }>('/auth/login.php', {
        username: username.trim(),
        password,
      });
      await api.setToken(data.token);
      api.setCurrentUserName(data.user?.name || null);
      await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(data.user));
      userRef.current = data.user;
      setUser(data.user);
      setIsOffline(false);
      refreshSettings().catch(() => {});
      // Preload core data into offline cache quietly so field work is ready immediately
      setTimeout(() => {
        preloadForOffline().catch(() => {});
        syncNow(false).catch(() => {});
      }, 400);
      return data.user;
    },
    [refreshSettings, preloadForOffline, syncNow]
  );

  const updateLocalUser = useCallback(async (u: AuthUser) => {
    setUser(u);
    await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(u));
  }, []);

  const updateApiUrl = useCallback(
    async (url: string) => {
      await api.setBaseUrl(url);
      setApiUrlState(api.baseUrl);
      await refreshSettings();
    },
    [refreshSettings]
  );

  const isAdmin = user?.role === 'admin';
  const isStaff = user?.role === 'staff';
  const isSalesperson = user?.role === 'salesperson';

  return (
    <AppContext.Provider
      value={{
        isReady,
        hasSeenOnboarding,
        completeOnboarding,
        user,
        settings,
        apiUrl,
        isAdmin,
        isStaff,
        isSalesperson,
        purchasePrefill,
        setPurchasePrefill,
        login,
        logout,
        updateLocalUser,
        refreshSettings,
        applySettings,
        updateApiUrl,
        toast,
        showToast,
        isOffline,
        isSyncing,
        offlineQueue,
        pendingCount,
        failedCount,
        lastSyncedAt,
        syncNow,
        preloadForOffline,
        retryQueueItem,
        discardQueueItem,
        biometricAvailable,
        biometricLabel,
        biometricEnabled,
        isAppLocked,
        setBiometricEnabled,
        unlockApp,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
