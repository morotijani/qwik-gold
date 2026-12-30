// src/context/AppContext.tsx
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, DEFAULT_API_URL, STORAGE_KEYS } from '../lib/api';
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

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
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

  const completeOnboarding = useCallback(async () => {
    setHasSeenOnboarding(true);
    await AsyncStorage.setItem(STORAGE_KEYS.ONBOARDING_DONE, '1').catch(() => {});
  }, []);

  const logout = useCallback(async () => {
    await api.setToken(null);
    await AsyncStorage.removeItem(STORAGE_KEYS.USER);
    setUser(null);
  }, []);

  useEffect(() => {
    api.setUnauthorizedHandler(() => {
      setUser(null);
      showToast('Session expired. Please sign in again.', 'error');
    });

    (async () => {
      try {
        await api.hydrate();
        setApiUrlState(api.baseUrl);

        const [savedUser, savedSettings, savedOnboarding] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.USER),
          AsyncStorage.getItem(STORAGE_KEYS.SETTINGS),
          AsyncStorage.getItem(STORAGE_KEYS.ONBOARDING_DONE),
        ]);

        if (savedOnboarding === '1') {
          setHasSeenOnboarding(true);
        }

        if (savedSettings) {
          try {
            const parsed = JSON.parse(savedSettings);
            setSettings({ ...DEFAULT_SETTINGS, ...parsed });
          } catch {}
        }

        if (api.token && savedUser) {
          try {
            setUser(JSON.parse(savedUser));
          } catch {}
        }
      } finally {
        // Render immediately from local cache — never block startup on network!
        setIsReady(true);
      }

      // Sync latest branding/settings in the background
      refreshSettings().catch(() => {});
    })();
  }, []);

  const login = useCallback(
    async (username: string, password: string): Promise<AuthUser> => {
      const data = await api.post<{ token: string; user: AuthUser }>('/auth/login.php', {
        username: username.trim(),
        password,
      });
      await api.setToken(data.token);
      await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(data.user));
      setUser(data.user);
      refreshSettings().catch(() => {});
      return data.user;
    },
    [refreshSettings]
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
