import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Flag,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { ReportModal } from '../../components/ReportModal';
import {
  getConversations,
  getMessages,
  markConversationRead,
  sendMessage,
} from '../../lib/marketplaceApi';
import { formatInr, formatRelativeTime } from '../../lib/format';
import { isDemoMode, supabase } from '../../lib/supabase';
import type { Message } from '../../types/domain';

const QUICK_CHIPS = [
  'Hi! Is this still available?',
  'Can we meet at Main Canteen?',
  'Can we meet at Central Library Steps?',
];

export function InboxPage() {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [input, setInput] = useState('');
  const [optimisticMsgs, setOptimisticMsgs] = useState<Message[]>([]);
  const [olderMsgs, setOlderMsgs] = useState<Message[]>([]);
  const [hasMoreHistory, setHasMoreHistory] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const { data: conversations = [], isLoading: loadingConvos } = useQuery({
    queryKey: ['conversations', profile?.id],
    queryFn: () => getConversations(profile!.id),
    enabled: Boolean(profile?.id),
    refetchInterval: isDemoMode ? 4000 : false,
  });

  const activeConvo = conversations.find((c) => c.id === conversationId);

  const { data: latestPage, refetch: refetchMessages } = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => getMessages(conversationId!, { limit: 50 }),
    enabled: Boolean(conversationId),
  });

  useEffect(() => {
    setOlderMsgs([]);
    setOptimisticMsgs([]);
    setSendError(null);
    if (latestPage) {
      setHasMoreHistory(latestPage.hasMore);
    }
  }, [conversationId, latestPage?.messages.length]);

  // Mark conversation read when open and visible (MSG-9)
  useEffect(() => {
    if (!conversationId) return;
    const markIfVisible = () => {
      if (document.visibilityState === 'visible') {
        void markConversationRead(conversationId).then(() => {
          void queryClient.invalidateQueries({ queryKey: ['conversations', profile?.id] });
        });
      }
    };
    markIfVisible();
    document.addEventListener('visibilitychange', markIfVisible);
    return () => document.removeEventListener('visibilitychange', markIfVisible);
  }, [conversationId, latestPage?.messages.length, profile?.id, queryClient]);

  // Supabase Realtime subscription + reconnect gap-refetch (PRD Section 9.6)
  useEffect(() => {
    if (isDemoMode || !supabase || !conversationId) return;
    const channel = supabase
      .channel(`room-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => {
          void refetchMessages();
          void queryClient.invalidateQueries({ queryKey: ['conversations', profile?.id] });
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void refetchMessages();
        }
      });

    return () => {
      void supabase!.removeChannel(channel);
    };
  }, [conversationId, profile?.id, queryClient, refetchMessages]);

  const combinedMessages = [
    ...olderMsgs,
    ...(latestPage?.messages || []),
    ...optimisticMsgs.filter(
      (om) =>
        !(latestPage?.messages || []).some(
          (m) => m.body === om.body && m.sender_id === om.sender_id && om.local_status === 'sent'
        )
    ),
  ];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [combinedMessages.length, conversationId]);

  const loadOlderMessages = async () => {
    if (!conversationId || combinedMessages.length === 0 || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const oldest = combinedMessages[0].created_at;
      const res = await getMessages(conversationId, { before: oldest, limit: 50 });
      setOlderMsgs((prev) => [...res.messages, ...prev]);
      setHasMoreHistory(res.hasMore);
    } finally {
      setLoadingOlder(false);
    }
  };

  const dispatchMessage = async (text: string, retryClientId?: string) => {
    if (!conversationId || !profile) return;
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 1000) return;

    const clientId = retryClientId || `local-${Date.now()}`;
    const optimistic: Message = {
      id: clientId,
      client_id: clientId,
      conversation_id: conversationId,
      sender_id: profile.id,
      body: trimmed,
      created_at: new Date().toISOString(),
      local_status: 'sending',
    };

    setSendError(null);
    setOptimisticMsgs((prev) =>
      retryClientId
        ? prev.map((m) => (m.client_id === retryClientId ? optimistic : m))
        : [...prev, optimistic]
    );

    try {
      await sendMessage(conversationId, trimmed);
      setOptimisticMsgs((prev) => prev.filter((m) => m.client_id !== clientId));
      await refetchMessages();
      void queryClient.invalidateQueries({ queryKey: ['conversations', profile.id] });
    } catch (err) {
      setSendError((err as Error).message);
      setOptimisticMsgs((prev) =>
        prev.map((m) => (m.client_id === clientId ? { ...m, local_status: 'failed' } : m))
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = input.trim();
    if (!val) return;
    setInput('');
    void dispatchMessage(val);
  };

  const isOtherSuspended = activeConvo?.other_user?.status === 'suspended';
  const listingRemoved = Boolean(
    activeConvo?.listing?.deleted_at || activeConvo?.listing?.moderation_status === 'removed'
  );

  return (
    <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant overflow-hidden min-h-[72vh]">
        {/* Left: Conversations List */}
        <aside
          className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-dark-outline-variant flex flex-col ${
            conversationId ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="px-4 py-3.5 border-b border-dark-outline-variant bg-dark-surface-container flex items-center justify-between">
            <h1 className="font-headline text-lg font-semibold">Inbox</h1>
            <span className="font-mono text-xs text-dark-primary">
              {conversations.length} THREADS
            </span>
          </div>

          {loadingConvos ? (
            <div className="p-4 text-sm text-dark-on-surface-variant">Loading chats...</div>
          ) : conversations.length === 0 ? (
            <div className="p-8 text-center flex flex-col items-center gap-3 my-auto">
              <MessageSquare className="w-8 h-8 text-dark-on-surface-variant" aria-hidden="true" />
              <p className="text-sm text-dark-on-surface-variant">
                No conversations yet. Open any listing and tap Message Seller.
              </p>
              <Link
                to="/"
                className="px-3.5 py-2 rounded bg-dark-primary-container text-dark-on-primary-container text-xs font-medium"
              >
                Browse listings
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-dark-outline-variant overflow-y-auto">
              {conversations.map((c) => {
                const isActive = c.id === conversationId;
                return (
                  <Link
                    key={c.id}
                    to={`/inbox/${c.id}`}
                    className={`flex items-start gap-3 p-3.5 transition-colors duration-state-change ${
                      isActive
                        ? 'bg-dark-surface-container border-l-2 border-accent'
                        : 'hover:bg-dark-surface-container/60'
                    }`}
                  >
                    <div className="w-12 h-12 rounded bg-dark-surface-container border border-dark-outline-variant overflow-hidden shrink-0">
                      {c.listing?.cover_url ? (
                        <img
                          src={c.listing.cover_url}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center font-mono text-[10px] text-dark-on-surface-variant">
                          [Q]
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-dark-on-surface truncate">
                          {c.other_user?.full_name || 'Student'}
                        </span>
                        <span className="font-mono text-[11px] text-dark-on-surface-variant shrink-0">
                          {formatRelativeTime(c.last_message_at || c.created_at)}
                        </span>
                      </div>
                      <p className="font-mono text-xs text-dark-primary truncate">
                        {c.listing ? `${c.listing.title} • ${formatInr(c.listing.price_inr)}` : 'Listing removed'}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-xs text-dark-on-surface-variant truncate">
                          {c.last_message_preview || 'Started conversation'}
                        </p>
                        {(c.unread_count || 0) > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-dark-primary-container text-dark-on-primary-container font-mono text-[10px] leading-[18px] text-center tabular-nums">
                            {c.unread_count}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right: Active Chatroom */}
        <section
          className={`lg:col-span-8 flex flex-col justify-between ${
            conversationId ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!conversationId || !activeConvo ? (
            <div className="m-auto p-8 text-center flex flex-col items-center gap-2 text-dark-on-surface-variant">
              <Lock className="w-6 h-6 text-dark-primary" aria-hidden="true" />
              <p className="text-sm">Select a conversation to view messages privately.</p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="px-4 py-3 border-b border-dark-outline-variant bg-dark-surface-container flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => navigate('/inbox')}
                    aria-label="Back to inbox"
                    className="lg:hidden p-1.5 rounded bg-dark-surface-container-high text-dark-on-surface"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-dark-on-surface truncate">
                      {activeConvo.other_user?.full_name || 'Student'}{' '}
                      <span className="font-mono text-xs font-normal text-dark-on-surface-variant">
                        ({activeConvo.other_user?.academic_year})
                      </span>
                    </p>
                    <div className="flex items-center gap-2">
                      {listingRemoved ? (
                        <span className="font-mono text-xs text-warning">Listing removed</span>
                      ) : (
                        <Link
                          to={`/listings/${activeConvo.listing_id}`}
                          className="font-mono text-xs text-dark-primary hover:underline truncate"
                        >
                          {activeConvo.listing?.title} •{' '}
                          {activeConvo.listing ? formatInr(activeConvo.listing.price_inr) : ''}
                          {activeConvo.listing?.status === 'sold' ? ' (SOLD)' : ''}
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-dark-surface-container-high border border-dark-outline-variant text-xs text-dark-on-surface-variant hover:text-dark-error shrink-0"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Report</span>
                </button>
              </div>

              {/* Safety Tips Banner (PRD Section 5.6) */}
              <div className="px-4 py-2 bg-dark-surface-container-high/70 border-b border-dark-outline-variant flex items-center gap-2 text-xs text-dark-on-surface-variant">
                <ShieldAlert className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <span>
                  Meet in public campus spots (Main Canteen, Central Library), inspect before paying, and never share OTPs or banking credentials.
                </span>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 p-4 flex flex-col gap-3 overflow-y-auto max-h-[54vh]">
                {hasMoreHistory && (
                  <button
                    type="button"
                    disabled={loadingOlder}
                    onClick={() => void loadOlderMessages()}
                    className="self-center px-3 py-1 rounded-full bg-dark-surface-container border border-dark-outline-variant text-xs font-mono text-dark-on-surface-variant hover:text-dark-on-surface"
                  >
                    {loadingOlder ? 'Loading...' : 'Load older messages'}
                  </button>
                )}

                {combinedMessages.length === 0 ? (
                  <p className="text-center text-xs font-mono text-dark-on-surface-variant my-auto">
                    No messages yet. Say hi or pick a campus meetup spot below.
                  </p>
                ) : (
                  combinedMessages.map((msg) => {
                    const isSelf = msg.sender_id === profile?.id;
                    return (
                      <div
                        key={msg.id}
                        className={`max-w-[82%] sm:max-w-md p-3 rounded-md ${
                          isSelf
                            ? 'self-end bg-dark-primary-container text-dark-on-primary-container'
                            : 'self-start bg-dark-surface-container border border-dark-outline-variant text-dark-on-surface'
                        }`}
                      >
                        <p className="text-sm whitespace-pre-wrap break-words">{msg.body}</p>
                        <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[11px] opacity-80 tabular-nums">
                          <span>
                            {msg.local_status === 'sending'
                              ? 'Sending...'
                              : msg.local_status === 'failed'
                              ? 'Failed'
                              : formatRelativeTime(msg.created_at)}
                          </span>
                          {msg.local_status === 'failed' && (
                            <button
                              type="button"
                              onClick={() => void dispatchMessage(msg.body, msg.client_id)}
                              className="inline-flex items-center gap-1 underline"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Retry
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              {/* Composer */}
              <div className="p-3 border-t border-dark-outline-variant bg-dark-surface-container flex flex-col gap-2">
                {isOtherSuspended ? (
                  <p className="text-xs font-mono text-dark-error text-center py-2">
                    Messaging is disabled because the other participant's account is suspended.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => void dispatchMessage(chip)}
                          className="px-2.5 py-1 rounded-full bg-dark-surface-container-high border border-dark-outline-variant text-xs font-mono text-dark-on-surface-variant hover:text-dark-on-surface"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                    {sendError && <p className="text-xs text-dark-error">{sendError}</p>}
                    <form onSubmit={handleSubmit} className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={1000}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder={`Message ${activeConvo.other_user?.full_name || 'student'}...`}
                        className="flex-1 min-h-[44px] rounded bg-dark-surface-container-lowest border border-dark-outline-variant px-3 text-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:border-accent focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!input.trim()}
                        className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded bg-dark-primary-container text-dark-on-primary-container text-sm font-medium disabled:opacity-40"
                      >
                        <Send className="w-4 h-4" aria-hidden="true" />
                        <span className="hidden sm:inline">Send</span>
                      </button>
                    </form>
                  </>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {activeConvo && (
        <ReportModal
          open={reportOpen}
          targetType="conversation"
          targetId={activeConvo.id}
          targetLabel={`Chat with ${activeConvo.other_user?.full_name || 'student'}`}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}
