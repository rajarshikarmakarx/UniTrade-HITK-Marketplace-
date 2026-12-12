import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getStoredTokens, isDemoMode } from '../lib/authStorage';
import { DEMO_STORAGE_KEY } from '../lib/demoStore';
import {
  createInboxWebSocketUrl,
  getConversations,
  getMyProfile,
  signOut,
} from '../lib/marketplaceApi';
import type { Message, Profile } from '../types/domain';

interface AuthContextValue {
  loading: boolean;
  isAuthenticated: boolean;
  onboarded: boolean;
  profile: Profile | null;
  suspendedError: string | null;
  unreadCount: number;
  wsConnected: boolean;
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
  const [wsConnected, setWsConnected] = useState(false);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    setSuspendedError(null);
    try {
      if (isDemoMode) {
        const res = await getMyProfile();
        const raw = localStorage.getItem(DEMO_STORAGE_KEY);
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
    refetchInterval: isDemoMode ? 4000 : wsConnected ? 30000 : 4000,
  });

  // WebSocket listener with automatic reconnect + heartbeat for live messages
  useEffect(() => {
    if (isDemoMode || !profile?.id) {
      setWsConnected(false);
      return;
    }

    let closedByCleanup = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let attempt = 0;

    const connect = () => {
      if (closedByCleanup) return;
      const wsUrl = createInboxWebSocketUrl();
      if (!wsUrl) return;

      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        attempt = 0;
        setWsConnected(true);
        void queryClient.invalidateQueries({ queryKey: ['conversations', profile.id] });
        pingTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send('ping');
          }
        }, 25000);
      };

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data as string) as {
            type?: string;
            conversation_id?: string;
            message?: Message;
          };
          if (data.type === 'message.created' && data.conversation_id) {
            const incoming = data.message;
            if (incoming) {
              queryClient.setQueryData<{ messages: Message[]; hasMore: boolean }>(
                ['messages', data.conversation_id],
                (old) => {
                  if (!old) return old;
                  if (old.messages.some((m) => m.id === incoming.id)) return old;
                  return { ...old, messages: [...old.messages, incoming] };
                }
              );
            }
            void queryClient.invalidateQueries({ queryKey: ['conversations', profile.id] });
            void queryClient.invalidateQueries({
              queryKey: ['messages', data.conversation_id],
            });
          } else if (data.type === 'conversation.updated') {
            void queryClient.invalidateQueries({ queryKey: ['conversations', profile.id] });
          }
        } catch {
          // ignore malformed event
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!closedByCleanup) {
          const delayMs = Math.min(10000, 1000 * Math.pow(2, attempt));
          attempt += 1;
          reconnectTimer = setTimeout(connect, delayMs);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      setWsConnected(false);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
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
        wsConnected,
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
