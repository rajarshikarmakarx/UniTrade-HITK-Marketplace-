import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Flag,
  Lock,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { ReportModal } from '../../components/ReportModal';
import {
  getConversations,
  getMessages,
  markConversationRead,
  sendMessage,
} from '../../lib/marketplaceApi';
import {
  formatClockTime,
  formatInr,
  formatShortRelative,
  getInitials,
} from '../../lib/format';
import { isDemoMode } from '../../lib/authStorage';
import type { Message } from '../../types/domain';

const MEETUP_PREFIX = '[MEETUP]';

export function InboxPage() {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const { profile, wsConnected } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState('');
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

  // Auto-select first conversation on desktop if none selected in URL
  useEffect(() => {
    if (!conversationId && conversations.length > 0 && window.innerWidth >= 1024) {
      navigate(`/inbox/${conversations[0].id}`, { replace: true });
    }
  }, [conversationId, conversations, navigate]);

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

  const filteredConversations = conversations.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.other_user?.full_name || '').toLowerCase().includes(q) ||
      (c.listing?.title || '').toLowerCase().includes(q) ||
      (c.last_message_preview || '').toLowerCase().includes(q)
    );
  });

  const isOtherSuspended = activeConvo?.other_user?.status === 'suspended';
  const listingRemoved = Boolean(
    activeConvo?.listing?.deleted_at || activeConvo?.listing?.moderation_status === 'removed'
  );

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-5">
      {/* Page Title */}
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-bold text-navy tracking-tight">
          Messages
        </h1>
        <p className="text-[14px] text-ink-secondary mt-0.5">
          Talk it through and plan your campus meetup.
        </p>
      </div>

      {/* Main Split Container */}
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-panel bg-surface border border-border-subtle shadow-card overflow-hidden h-[calc(100dvh-14.5rem)] min-h-[520px]">
        {/* Left Sidebar: Inbox */}
        <aside
          className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-border-subtle flex flex-col bg-surface min-h-0 ${
            conversationId ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-4 pb-3 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-navy">Inbox</h2>
              {!isDemoMode && (
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    wsConnected
                      ? 'bg-sage text-sage-text'
                      : 'bg-surface-muted text-ink-secondary'
                  }`}
                >
                  {wsConnected ? '● LIVE' : '● SYNCING'}
                </span>
              )}
            </div>

            <div className="relative">
              <Search
                className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages"
                aria-label="Search messages"
                className="w-full h-10 rounded-control bg-surface border border-border-subtle pl-9 pr-3 text-[13px] text-navy placeholder:text-ink-muted focus:border-navy focus:outline-none"
              />
            </div>
          </div>

          {loadingConvos ? (
            <div className="p-6 text-sm text-ink-secondary">Loading messages...</div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-8 text-center flex flex-col items-center gap-3 my-auto">
              <div className="w-12 h-12 rounded-full bg-sage text-sage-text flex items-center justify-center">
                <MessageCircle className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-navy">
                {conversations.length === 0 ? 'No conversations yet' : 'No matching chats'}
              </p>
              <p className="text-xs text-ink-secondary max-w-xs">
                {conversations.length === 0
                  ? 'Open any listing on the marketplace and tap Message Seller to start chatting.'
                  : 'Try a different search keyword.'}
              </p>
              {conversations.length === 0 && (
                <Link
                  to="/browse"
                  className="mt-1 px-4 py-2 rounded-control bg-accent hover:bg-accent-hover text-navy text-xs font-semibold transition-colors"
                >
                  Browse items
                </Link>
              )}
            </div>
          ) : (
            <div className="px-3 pb-3 flex flex-col gap-1 overflow-y-auto">
              {filteredConversations.map((c) => {
                const isActive = c.id === conversationId;
                const previewText = (c.last_message_preview || 'Started conversation').replace(
                  MEETUP_PREFIX,
                  'Meetup:'
                );
                return (
                  <Link
                    key={c.id}
                    to={`/inbox/${c.id}`}
                    className={`flex items-center gap-3 px-3 py-3 rounded-[12px] transition-colors ${
                      isActive ? 'bg-sage' : 'hover:bg-surface-soft'
                    }`}
                  >
                    {c.other_user?.avatar_url ? (
                      <img
                        src={c.other_user.avatar_url}
                        alt={c.other_user.full_name}
                        className="w-10 h-10 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          isActive
                            ? 'bg-surface text-navy'
                            : 'bg-surface-muted text-navy'
                        }`}
                      >
                        {getInitials(c.other_user?.full_name || 'S')}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-bold text-navy truncate">
                          {c.other_user?.full_name || 'Student'}
                        </span>
                        <span className="text-[11px] text-ink-muted shrink-0">
                          {formatShortRelative(c.last_message_at || c.created_at)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-[12px] text-ink-secondary truncate">{previewText}</p>
                        {(c.unread_count || 0) > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-navy text-accent text-[10px] font-bold leading-[18px] text-center tabular-nums shrink-0">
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

        {/* Right Panel: Active Thread */}
        <section
          className={`lg:col-span-8 flex flex-col justify-between bg-surface min-h-0 ${
            conversationId ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!conversationId || !activeConvo ? (
            <div className="m-auto p-10 text-center flex flex-col items-center gap-3 text-ink-secondary">
              <div className="w-12 h-12 rounded-full bg-sage text-sage-text flex items-center justify-center">
                <Lock className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-navy">Private campus messaging</p>
              <p className="text-xs text-ink-secondary max-w-xs">
                Select a conversation on the left to view messages or arrange a safe on-campus meetup.
              </p>
            </div>
          ) : (
            <>
              {/* Participant Header */}
              <div className="px-5 py-3.5 border-b border-border-subtle bg-surface flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => navigate('/inbox')}
                    aria-label="Back to messages"
                    className="lg:hidden p-2 rounded-control bg-surface-muted text-navy"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  {activeConvo.other_user?.avatar_url ? (
                    <img
                      src={activeConvo.other_user.avatar_url}
                      alt={activeConvo.other_user.full_name}
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-sage text-sage-text flex items-center justify-center text-xs font-bold shrink-0">
                      {getInitials(activeConvo.other_user?.full_name || 'S')}
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-navy truncate">
                      {activeConvo.other_user?.full_name || 'Student'}
                    </p>
                    <p className="text-[12px] text-ink-secondary truncate">
                      {activeConvo.other_user?.department
                        ? `${activeConvo.other_user.department} · `
                        : ''}
                      {activeConvo.other_user?.academic_year || 'Campus student'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline-flex px-3 py-1 rounded-full bg-sage text-sage-text text-[11px] font-semibold">
                    Campus student
                  </span>
                  <button
                    type="button"
                    onClick={() => setReportOpen(true)}
                    aria-label="Report conversation"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-control border border-border-subtle text-xs font-medium text-ink-secondary hover:text-navy hover:bg-surface-soft transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Report</span>
                  </button>
                </div>
              </div>

              {/* Listing Context Sub-bar */}
              <div className="px-5 py-2.5 bg-surface-soft border-b border-border-subtle flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {activeConvo.listing?.cover_url && (
                    <img
                      src={activeConvo.listing.cover_url}
                      alt={activeConvo.listing.title}
                      className="w-11 h-8 rounded-[6px] object-cover border border-border-subtle shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    {listingRemoved ? (
                      <span className="text-xs font-semibold text-status-sold-text">
                        Listing removed
                      </span>
                    ) : (
                      <>
                        <p className="text-[13px] font-semibold text-navy truncate">
                          {activeConvo.listing?.title}
                        </p>
                        <p className="text-[12px] text-ink-secondary tabular-nums">
                          {activeConvo.listing ? formatInr(activeConvo.listing.price_inr) : ''}
                          {activeConvo.listing?.status === 'sold' ? ' · Sold' : ''}
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {!listingRemoved && (
                  <Link
                    to={`/listings/${activeConvo.listing_id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-surface border border-border-subtle text-[12px] font-semibold text-navy hover:bg-canvas transition-colors shrink-0"
                  >
                    <span>View listing</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>

              {/* Messages Feed */}
              <div className="flex-1 min-h-0 p-5 flex flex-col gap-3 overflow-y-auto bg-surface">
                {hasMoreHistory && (
                  <button
                    type="button"
                    disabled={loadingOlder}
                    onClick={() => void loadOlderMessages()}
                    className="self-center px-3.5 py-1.5 rounded-full bg-surface-soft border border-border-subtle text-xs font-medium text-ink-secondary hover:text-navy transition-colors"
                  >
                    {loadingOlder ? 'Loading...' : 'Load older messages'}
                  </button>
                )}

                {combinedMessages.length === 0 ? (
                  <p className="text-center text-xs text-ink-muted my-auto">
                    No messages yet. Say hi or agree on a public campus meetup spot.
                  </p>
                ) : (
                  <>
                    <div className="text-center text-[11px] font-medium text-ink-muted my-1">
                      Today
                    </div>
                    {combinedMessages.map((msg) => {
                      if (msg.body.startsWith(MEETUP_PREFIX)) {
                        const meetupDetail = msg.body.slice(MEETUP_PREFIX.length).trim();
                        return (
                          <div
                            key={msg.id}
                            className="rounded-[12px] bg-sage border border-sage-border p-3.5 flex items-center justify-between gap-3 mt-1"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-[8px] bg-accent text-navy flex items-center justify-center shrink-0">
                                <Calendar className="w-4 h-4" aria-hidden="true" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[13px] font-bold text-navy">Meetup agreed</p>
                                <p className="text-[12px] text-sage-text truncate">
                                  {meetupDetail}
                                </p>
                              </div>
                            </div>
                            <Check className="w-4 h-4 text-sage-text shrink-0" aria-hidden="true" />
                          </div>
                        );
                      }

                      const isSelf = msg.sender_id === profile?.id;
                      return (
                        <div
                          key={msg.id}
                          className={`max-w-[82%] sm:max-w-md px-4 py-2.5 ${
                            isSelf
                              ? 'self-end bg-sage text-navy rounded-[14px] rounded-br-[4px]'
                              : 'self-start bg-[#F2F2F5] text-navy rounded-[14px] rounded-bl-[4px]'
                          }`}
                        >
                          <p className="text-[13px] whitespace-pre-wrap break-words leading-relaxed">
                            {msg.body}
                          </p>
                          <div className="mt-1 flex items-center justify-between gap-3 text-[10px] text-ink-secondary tabular-nums">
                            <span>
                              {msg.local_status === 'sending'
                                ? 'Sending...'
                                : msg.local_status === 'failed'
                                ? 'Failed'
                                : formatClockTime(msg.created_at)}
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
                    })}
                  </>
                )}
                <div ref={endRef} />
              </div>

              {/* Composer */}
              <div className="p-4 border-t border-border-subtle bg-surface flex flex-col gap-2">
                {isOtherSuspended ? (
                  <p className="text-xs font-medium text-status-sold-text text-center py-2">
                    Messaging is disabled because the other participant&apos;s account is suspended.
                  </p>
                ) : (
                  <>
                    {sendError && <p className="text-xs text-status-sold-text">{sendError}</p>}
                    <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
                      <input
                        type="text"
                        maxLength={1000}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Write a message..."
                        className="flex-1 h-11 rounded-control bg-surface border border-border-subtle px-4 text-[13px] text-navy placeholder:text-ink-muted focus:border-navy focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!input.trim()}
                        aria-label="Send message"
                        className="inline-flex items-center justify-center gap-1.5 px-4 h-11 rounded-control bg-accent hover:bg-accent-hover text-navy text-[13px] font-semibold disabled:opacity-45 transition-colors"
                      >
                        <Send className="w-4 h-4" aria-hidden="true" />
                        <span>Send</span>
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
