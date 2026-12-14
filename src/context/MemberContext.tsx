import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type MemberDTO } from '../lib/api.ts';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface AppContextValue {
  members: MemberDTO[];
  activeMember: MemberDTO | null;
  isLoadingMembers: boolean;
  membersError: string | null;
  switchMember: (memberId: string) => void;
  refreshAllData: () => Promise<void>;
  toasts: ToastItem[];
  showToast: (message: string, variant?: ToastVariant) => void;
  dismissToast: (id: string) => void;
  isDark: boolean;
  toggleDark: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const ACTIVE_MEMBER_STORAGE_KEY = 'skillswap_active_member_id';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_MEMBER_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isDark, setIsDark] = useState<boolean>(true);

  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, [isDark]);

  const membersQuery = useQuery({
    queryKey: ['members'],
    queryFn: api.getMembers,
    staleTime: 0,
  });

  const members = membersQuery.data?.members ?? [];

  const activeMember = useMemo(() => {
    if (members.length === 0) return null;
    if (selectedMemberId) {
      const match = members.find((m) => m.id === selectedMemberId);
      if (match) return match;
    }
    return members[0];
  }, [members, selectedMemberId]);

  useEffect(() => {
    if (activeMember && activeMember.id !== selectedMemberId) {
      setSelectedMemberId(activeMember.id);
      try {
        localStorage.setItem(ACTIVE_MEMBER_STORAGE_KEY, activeMember.id);
      } catch {
        // Ignore storage failures
      }
    }
  }, [activeMember, selectedMemberId]);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const switchMember = useCallback(
    (memberId: string) => {
      setSelectedMemberId(memberId);
      try {
        localStorage.setItem(ACTIVE_MEMBER_STORAGE_KEY, memberId);
      } catch {
        // Ignore storage failures
      }
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      void queryClient.invalidateQueries({ queryKey: ['learner-bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['mentor-bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['member-offers'] });
      void queryClient.invalidateQueries({ queryKey: ['offer-detail'] });
    },
    [queryClient],
  );

  const refreshAllData = useCallback(async () => {
    await queryClient.invalidateQueries();
  }, [queryClient]);

  const toggleDark = useCallback(() => {
    setIsDark((prev) => !prev);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      members,
      activeMember,
      isLoadingMembers: membersQuery.isLoading,
      membersError: membersQuery.error
        ? membersQuery.error instanceof Error
          ? membersQuery.error.message
          : 'Failed to load members.'
        : null,
      switchMember,
      refreshAllData,
      toasts,
      showToast,
      dismissToast,
      isDark,
      toggleDark,
    }),
    [
      members,
      activeMember,
      membersQuery.isLoading,
      membersQuery.error,
      switchMember,
      refreshAllData,
      toasts,
      showToast,
      dismissToast,
      isDark,
      toggleDark,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
