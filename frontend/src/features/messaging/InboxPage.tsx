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
import { formatInr, formatRelativeTime, getInitials } from '../../lib/format';
import { isDemoMode } from '../../lib/authStorage';
import type { Message } from '../../types/domain';

const QUICK_CHIPS = [
  'Hi! Is this still available?',
  'Can we meet at Main Canteen?',
  'Can we meet at Central Library Steps?',
];

export function InboxPage() {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const { profile, wsConnected } = useAuth();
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
    refetchInterval: isDemoMode || !wsConnected ? 3000 : false,
  });

  const activeConvo = conversations.find((c) => c.id === conversationId);

  const { data: latestPage, refetch: refetchMessages } = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => getMessages(conversationId!, { limit: 50 }),
    enabled: Boolean(conversationId),
    refetchInterval: !isDemoMode && !wsConnected ? 3000 : false,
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

  // Re-sync when browser reconnects online (realtime push handled by AuthContext WebSocket)
  useEffect(() => {
    if (isDemoMode || !conversationId) return;
    const handleOnline = () => {
      void refetchMessages();
      void queryClient.invalidateQueries({ queryKey: ['conversations', profile?.id] });
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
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
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-panel bg-surface border border-border-subtle shadow-card overflow-hidden h-[calc(100dvh-10rem)] md:h-[74vh] min-h-[480px]">
        {/* Left Sidebar: Threads (~35% = 4 cols) */}
        <aside
          className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-border-subtle flex flex-col bg-surface min-h-0 ${
            conversationId ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
            <div className="flex items-center gap-2.5">
<h1 className="text-xl font-bold text-ink tracking-tight" style={{ color: '#731420' }}>
  Messages
</h1>
              {!isDemoMode && (
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    wsConnected
                      ? 'bg-status-available-bg text-status-available-text'
                      : 'bg-brand-tint text-brand'
                  }`}
                >
                  {wsConnected ? '● LIVE' : '● SYNCING'}
                </span>
              )}
            </div>
            <span className="text-xs font-medium text-ink-muted">
              {conversations.length} {conversations.length === 1 ? 'chat' : 'chats'}
            </span>
          </div>

          {loadingConvos ? (
            <div className="p-6 text-sm text-ink-secondary">Loading messages...</div>
          ) : conversations.length === 0 ? (
            <div className="p-8 text-center flex flex-col items-center gap-3 my-auto">
              <div className="w-12 h-12 rounded-full bg-brand-tint text-brand flex items-center justify-center">
                <MessageSquare className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-ink">No conversations yet</p>
              <p className="text-xs text-ink-secondary max-w-xs">
                Open any listing on the marketplace and tap Message Seller to start chatting.
              </p>
              <Link
                to="/browse"
                className="mt-1 px-4 py-2 rounded-control bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
              >
                Browse Listings
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-border-subtle overflow-y-auto">
              {conversations.map((c) => {
                const isActive = c.id === conversationId;
                return (
                  <Link
                    key={c.id}
                    to={`/inbox/${c.id}`}
                    className={`flex items-start gap-3 px-4 py-3.5 transition-colors ${
                      isActive ? 'bg-brand-tint' : 'hover:bg-surface-soft'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-control bg-surface-muted border border-border-subtle overflow-hidden shrink-0">
                      {c.listing?.cover_url ? (
                        <img
                          src={c.listing.cover_url}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs font-bold text-brand bg-brand-tint">
                          {getInitials(c.other_user?.full_name || 'S')}
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-ink truncate">
                          {c.other_user?.full_name || 'Student'}
                        </span>
                        <span className="text-[11px] text-ink-muted shrink-0">
                          {formatRelativeTime(c.last_message_at || c.created_at)}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-brand truncate mt-0.5">
                        {c.listing
                          ? `${c.listing.title} • ${formatInr(c.listing.price_inr)}`
                          : 'Listing removed'}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-xs text-ink-secondary truncate">
                          {c.last_message_preview || 'Started conversation'}
                        </p>
                        {(c.unread_count || 0) > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-brand text-white text-[11px] font-bold leading-5 text-center tabular-nums shrink-0">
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

        {/* Right Panel: Active Thread (~65% = 8 cols) */}
        <section
          className={`lg:col-span-8 flex flex-col justify-between bg-surface-soft/50 min-h-0 ${
            conversationId ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!conversationId || !activeConvo ? (
            <div className="m-auto p-10 text-center flex flex-col items-center gap-3 text-ink-secondary">
              <div className="w-12 h-12 rounded-full bg-brand-tint text-brand flex items-center justify-center">
                <Lock className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-ink">Private campus messaging</p>
              <p className="text-xs text-ink-secondary max-w-xs">
                Select a conversation on the left to view messages or arrange a safe on-campus meetup.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-5 py-3.5 border-b border-border-subtle bg-surface flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => navigate('/inbox')}
                    aria-label="Back to messages"
                    className="lg:hidden p-2 rounded-control bg-surface-muted text-ink hover:bg-brand-tint"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  {activeConvo.listing?.cover_url && (
                    <Link
                      to={`/listings/${activeConvo.listing_id}`}
                      className="w-11 h-11 rounded-control bg-surface-muted border border-border-subtle overflow-hidden shrink-0 hidden sm:block"
                    >
                      <img
                        src={activeConvo.listing.cover_url}
                        alt={activeConvo.listing.title}
                        className="w-full h-full object-cover"
                      />
                    </Link>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-ink truncate">
                        {activeConvo.other_user?.full_name || 'Student'}
                      </p>
                      {activeConvo.other_user?.academic_year && (
                        <span className="text-xs text-ink-muted shrink-0">
                          • {activeConvo.other_user.academic_year}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      {listingRemoved ? (
                        <span className="text-xs font-medium text-status-sold-text">
                          Listing removed
                        </span>
                      ) : (
                        <Link
                          to={`/listings/${activeConvo.listing_id}`}
                          className="text-xs font-semibold text-brand hover:underline truncate"
                        >
                          {activeConvo.listing?.title} •{' '}
                          {activeConvo.listing ? formatInr(activeConvo.listing.price_inr) : ''}
                          {activeConvo.listing?.status === 'sold' ? ' (Sold)' : ''}
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-surface border border-border-subtle text-xs font-medium text-ink-secondary hover:text-brand hover:border-brand/40 transition-colors shrink-0"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Report</span>
                </button>
              </div>

              {/* Safety Tips Banner */}
              <div className="px-5 py-2.5 bg-surface border-b border-border-subtle flex items-center gap-2.5 text-xs text-ink-secondary">
                <ShieldAlert className="w-4 h-4 text-status-available-text shrink-0" aria-hidden="true" />
                <span>
                  Meet in public campus spots (Main Canteen, Central Library), inspect before paying, and never share OTPs or banking credentials.
                </span>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 min-h-0 p-4 sm:p-5 flex flex-col gap-3 overflow-y-auto">
                {hasMoreHistory && (
                  <button
                    type="button"
                    disabled={loadingOlder}
                    onClick={() => void loadOlderMessages()}
                    className="self-center px-3.5 py-1.5 rounded-full bg-surface border border-border-subtle text-xs font-medium text-ink-secondary hover:text-ink transition-colors"
                  >
                    {loadingOlder ? 'Loading...' : 'Load older messages'}
                  </button>
                )}

                {combinedMessages.length === 0 ? (
                  <p className="text-center text-xs text-ink-muted my-auto">
                    No messages yet. Say hi or pick a campus meetup spot below.
                  </p>
                ) : (
                  combinedMessages.map((msg) => {
                    const isSelf = msg.sender_id === profile?.id;
                    return (
                      <div
                        key={msg.id}
                        className={`max-w-[82%] sm:max-w-md px-4 py-3 ${
                          isSelf
                            ? 'self-end bg-brand-blush text-ink rounded-2xl rounded-br-sm'
                            : 'self-start bg-surface border border-border-subtle text-ink rounded-2xl rounded-bl-sm shadow-sm'
                        }`}
                      >
                        <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                          {msg.body}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-3 text-[11px] text-ink-muted tabular-nums">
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
                              className="inline-flex items-center gap-1 text-status-sold-text font-semibold underline"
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
              <div className="p-4 border-t border-border-subtle bg-surface flex flex-col gap-2.5">
                {isOtherSuspended ? (
                  <p className="text-xs font-medium text-status-sold-text text-center py-2">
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
                          className="px-3 py-1 rounded-full bg-surface-muted border border-border-subtle text-xs font-medium text-ink-body hover:bg-brand-tint hover:text-brand transition-colors"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                    {sendError && <p className="text-xs text-status-sold-text">{sendError}</p>}
                    <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
                      <input
                        type="text"
                        maxLength={1000}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder={`Type a message to ${activeConvo.other_user?.full_name || 'student'}...`}
                        className="flex-1 min-h-[44px] rounded-full bg-surface-soft border border-border-subtle px-4 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!input.trim()}
                        aria-label="Send message"
                        className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-control bg-brand hover:bg-brand-hover text-white text-sm font-semibold disabled:opacity-40 transition-colors"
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
