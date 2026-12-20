import { create } from 'zustand';
import { UserProfile, UnitPreference } from './types.ts';
import { apiClient } from '../../../shared/api/client.ts';

// Clean up legacy localStorage auth token if present
try {
  localStorage.removeItem('neverpaid_auth_v1');
} catch {}

function dispatchQueryClear() {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('np:query-clear'));
  }
}

interface AuthState {
  accessToken: string | null;
  user: UserProfile | null;
  unitPreference: UnitPreference;
  authProvider: 'google' | 'dev' | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  setAuth: (token: string, user: UserProfile, provider?: 'google' | 'dev') => void;
  setUnitPreference: (unit: UnitPreference) => void;
  updateUserStats: (stats: Partial<UserProfile>) => void;
  checkSession: () => Promise<boolean>;
  clearSession: () => void;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  user: null,
  unitPreference: 'kg',
  authProvider: null,
  isAuthenticated: false,
  isInitializing: true,

  setAuth: (token, user, provider) => {
    dispatchQueryClear();
    const resolvedProvider =
      provider ||
      (user.auth_provider === 'google'
        ? 'google'
        : user.avatar_url?.includes('googleusercontent.com')
          ? 'google'
          : 'dev');
    try {
      localStorage.setItem('np_user_auth_provider', resolvedProvider);
    } catch {}
    set({
      accessToken: token,
      user,
      unitPreference: user.unit_preference || 'kg',
      authProvider: resolvedProvider,
      isAuthenticated: true,
      isInitializing: false,
    });
  },

  setUnitPreference: (unit) =>
    set((state) => ({
      unitPreference: unit,
      user: state.user ? { ...state.user, unit_preference: unit } : null,
    })),

  updateUserStats: (stats) =>
    set((state) => ({
      user: state.user ? { ...state.user, ...stats } : null,
    })),

  checkSession: async () => {
    try {
      const user = await apiClient<UserProfile>('/me');
      let storedProvider: 'google' | 'dev' | null = null;
      try {
        const raw = localStorage.getItem('np_user_auth_provider');
        if (raw === 'google' || raw === 'dev') storedProvider = raw;
      } catch {}
      const resolvedProvider =
        user.auth_provider === 'google'
          ? 'google'
          : storedProvider || (user.avatar_url?.includes('googleusercontent.com') ? 'google' : null);
      set({
        user,
        unitPreference: user.unit_preference || 'kg',
        authProvider: resolvedProvider,
        isAuthenticated: true,
        isInitializing: false,
      });
      return true;
    } catch {
      set({
        user: null,
        authProvider: null,
        isAuthenticated: false,
        isInitializing: false,
      });
      return false;
    }
  },

  clearSession: () => {
    dispatchQueryClear();
    set({
      accessToken: null,
      user: null,
      authProvider: null,
      isAuthenticated: false,
      isInitializing: false,
    });
  },

  logout: async () => {
    try {
      await apiClient('/auth/logout', { method: 'POST' });
    } catch {
      // Local sign-out must also work offline.
    } finally {
      get().clearSession();
    }
  },
}));
