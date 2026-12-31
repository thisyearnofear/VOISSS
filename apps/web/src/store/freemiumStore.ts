import React from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { crossPlatformStorage } from '@voisss/shared';
// Contributor studio access is intentionally simple: signed-out users are
// guests and authenticated contributors share the same lightweight transformation
// usage counters. Token-backed premium tiers were retired with token-gated pricing.
export type UserTier = 'guest' | 'free';

interface FreemiumState {
  // User tier — lightweight authentication state only
  userTier: UserTier;

  // Weekly limits for server-cost transformation tools. Contributor recording
  // saves are not quota-gated locally: they are user-signed chain transactions
  // and storage uploads already have authenticated server rate limits.
  weeklyAIVoiceUsed: number;
  weeklyDubbingUsed: number;
  lastResetDate: string;

  // Weekly limits (constants)
  WEEKLY_AI_VOICE_LIMIT: number;
  WEEKLY_DUBBING_LIMIT: number;

  // Actions
  canUseAIVoice: () => boolean;
  canUseDubbing: () => boolean;
  incrementAIVoiceUsage: () => void;
  incrementDubbingUsage: () => void;
  resetWeeklyLimits: () => void;
  setUserTier: (tier: UserTier) => void;
  getRemainingQuota: () => { aiVoice: number; dubbing: number };
}

export const useFreemiumStore = create<FreemiumState>()(
  persist(
    (set, get) => ({
      userTier: 'guest',
      weeklyAIVoiceUsed: 0,
      weeklyDubbingUsed: 0,
      lastResetDate: getWeekStartDate(),

      WEEKLY_AI_VOICE_LIMIT: 3,
      WEEKLY_DUBBING_LIMIT: 3,

      canUseAIVoice: () => {
        const state = get();
        if (state.lastResetDate !== getWeekStartDate()) state.resetWeeklyLimits();
        return state.weeklyAIVoiceUsed < state.WEEKLY_AI_VOICE_LIMIT;
      },

      canUseDubbing: () => {
        const state = get();
        if (state.lastResetDate !== getWeekStartDate()) state.resetWeeklyLimits();
        return state.weeklyDubbingUsed < state.WEEKLY_DUBBING_LIMIT;
      },

      incrementAIVoiceUsage: () => {
        const state = get();
        set({ weeklyAIVoiceUsed: state.weeklyAIVoiceUsed + 1 });
      },

      incrementDubbingUsage: () => {
        const state = get();
        set({ weeklyDubbingUsed: state.weeklyDubbingUsed + 1 });
      },

      resetWeeklyLimits: () => {
        set({
          weeklyAIVoiceUsed: 0,
          weeklyDubbingUsed: 0,
          lastResetDate: getWeekStartDate(),
        });
      },

      setUserTier: (tier: UserTier) => set({ userTier: tier }),

      getRemainingQuota: () => {
        const state = get();
        if (state.lastResetDate !== getWeekStartDate()) state.resetWeeklyLimits();
        return {
          aiVoice: Math.max(0, state.WEEKLY_AI_VOICE_LIMIT - state.weeklyAIVoiceUsed),
          dubbing: Math.max(0, state.WEEKLY_DUBBING_LIMIT - state.weeklyDubbingUsed),
        };
      },
    }),
    {
      name: 'voisss-freemium-storage',
      storage: createJSONStorage(() => ({
        getItem: async (name: string) => {
          try { return await crossPlatformStorage.getItem(name) || null; }
          catch { return null; }
        },
        setItem: async (name: string, value: string) => {
          try { await crossPlatformStorage.setItem(name, value); } catch { /* no-op */ }
        },
        removeItem: async (name: string) => {
          try { await crossPlatformStorage.removeItem(name); } catch { /* no-op */ }
        },
      })),
      skipHydration: true,
    }
  )
);

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getWeekStartDate(): string {
  const now = new Date();
  const dayOfWeek = now.getDay();
  const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  monday.setHours(0, 0, 0, 0);
  return monday.toISOString();
}

// ─── Sync hook ────────────────────────────────────────────────────────────────
/**
 * Keeps transformation usage state aligned with lightweight authentication.
 * There is no token-backed premium tier.
 */
export const useSyncUserTier = (isWalletConnected: boolean) => {
  const setUserTier = useFreemiumStore(state => state.setUserTier);

  React.useEffect(() => {
    setUserTier(isWalletConnected ? 'free' : 'guest');
  }, [isWalletConnected, setUserTier]);
};
