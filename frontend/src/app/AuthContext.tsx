import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isDemoMode, supabase } from '../lib/supabase';
import { getConversations, getMyProfile, signOut } from '../lib/marketplaceApi';
import type { Profile } from '../types/domain';

interface AuthContextValue {
  loading: boolean;
  isAuthenticated: boolean;
  onboarded: boolean;
  profile: Profile | null;
  suspendedError: string | null;
  unreadCount: number;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [suspendedError, setSuspendedError] = useState<string | null>(null);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    setSuspendedError(null);
    try {
      if (isDemoMode) {
        const res = await getMyProfile();
        // In demo mode, currentUserId might exist even before onboarding
        const raw = localStorage.getItem('quadmart_demo_state_v1');
        const parsed = raw ? (JSON.parse(raw) as { currentUserId?: string | null }) : {};
        setHasSession(Boolean(parsed.currentUserId));
        setOnboarded(res.onboarded);
        setProfile(res.profile);
      } else {
        const { data } = await supabase!.auth.getSession();
        if (!data.session) {
          setHasSession(false);
          setOnboarded(false);
          setProfile(null);
        } else {
          setHasSession(true);
          const res = await getMyProfile();
          setOnboarded(res.onboarded);
          setProfile(res.profile);
        }
      }
    } catch (err) {
      const e = err as Error & { code?: string };
      if (e.code === 'ACCOUNT_SUSPENDED') {
        setSuspendedError(e.message);
        setHasSession(false);
        setProfile(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
    if (!isDemoMode && supabase) {
      const { data: listener } = supabase.auth.onAuthStateChange(() => {
        void refreshAuth();
      });
      return () => {
        listener.subscription.unsubscribe();
      };
    }
  }, [refreshAuth]);

  const { data: conversations = [] } = useQuery({
    queryKey: ['conversations', profile?.id],
    queryFn: () => getConversations(profile!.id),
    enabled: Boolean(profile?.id && onboarded),
    refetchInterval: isDemoMode ? 5000 : 30000,
  });

  // Realtime unread updates when Supabase is connected
  useEffect(() => {
    if (isDemoMode || !supabase || !profile?.id) return;
    const channel = supabase
      .channel(`inbox-badge-${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['conversations', profile.id] });
        }
      )
      .subscribe();
    return () => {
      void supabase!.removeChannel(channel);
    };
  }, [profile?.id, queryClient]);

  const unreadCount = conversations.reduce((acc, c) => acc + (c.unread_count || 0), 0);

  const logout = useCallback(async () => {
    await signOut();
    queryClient.clear();
    await refreshAuth();
  }, [queryClient, refreshAuth]);

  return (
    <AuthContext.Provider
      value={{
        loading,
        isAuthenticated: hasSession,
        onboarded,
        profile,
        suspendedError,
        unreadCount,
        refreshAuth,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
