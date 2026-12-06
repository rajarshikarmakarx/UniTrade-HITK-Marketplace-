import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getStoredTokens, isDemoMode } from '../lib/authStorage';
import {
  createInboxWebSocketUrl,
  getConversations,
  getMyProfile,
  signOut,
} from '../lib/marketplaceApi';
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
        const raw = localStorage.getItem('unitrade_demo_state_v1');
        const parsed = raw ? (JSON.parse(raw) as { currentUserId?: string | null }) : {};
        setHasSession(Boolean(parsed.currentUserId));
        setOnboarded(res.onboarded);
        setProfile(res.profile);
      } else {
        const { accessToken, refreshToken } = getStoredTokens();
        if (!accessToken && !refreshToken) {
          setHasSession(false);
          setOnboarded(false);
          setProfile(null);
        } else {
          const res = await getMyProfile();
          setHasSession(true);
          setOnboarded(res.onboarded);
          setProfile(res.profile);
        }
      }
    } catch (err) {
      const e = err as Error & { code?: string };
      if (e.code === 'ACCOUNT_SUSPENDED') {
        setSuspendedError(e.message);
      }
      setHasSession(false);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const { data: conversations = [] } = useQuery({
    queryKey: ['conversations', profile?.id],
    queryFn: () => getConversations(profile!.id),
    enabled: Boolean(profile?.id && onboarded),
    refetchInterval: isDemoMode ? 5000 : 30000,
  });

  // WebSocket listener for live inbox unread updates & message broadcasts
  useEffect(() => {
    if (isDemoMode || !profile?.id) return;
    const wsUrl = createInboxWebSocketUrl();
    if (!wsUrl) return;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data as string) as {
            type?: string;
            conversation_id?: string;
          };
          if (data.type === 'message.created') {
            void queryClient.invalidateQueries({ queryKey: ['conversations', profile.id] });
            if (data.conversation_id) {
              void queryClient.invalidateQueries({
                queryKey: ['messages', data.conversation_id],
              });
            }
          }
        } catch {
          // ignore malformed event
        }
      };
    } catch {
      // fallback to polling
    }
    return () => {
      ws?.close();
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
