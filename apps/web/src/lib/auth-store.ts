'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthTokens, UserDto } from '@graphforge/api-contracts';

interface AuthState {
  user: UserDto | null;
  tokens: AuthTokens | null;
  setAuth: (user: UserDto, tokens: AuthTokens) => void;
  logout: () => void;
}

/**
 * Client auth store. NOTE (hardening follow-up): for production, the refresh token should
 * move to an httpOnly cookie set by the API; the access token can stay in memory. This
 * localStorage baseline keeps the client flow simple for now.
 */
export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      tokens: null,
      setAuth: (user, tokens) => set({ user, tokens }),
      logout: () => set({ user: null, tokens: null }),
    }),
    { name: 'gf-auth' },
  ),
);
