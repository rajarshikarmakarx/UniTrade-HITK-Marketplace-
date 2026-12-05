import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCircle2, Edit3, Heart, MessageSquare, RotateCcw, Trash2 } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import {
  deleteListing,
  getConversations,
  getMyListings,
  getNotifications,
  getSavedListings,
  markNotificationRead,
  toggleSaveListing,
  updateListingStatus,
} from '../../lib/marketplaceApi';
import { formatInr, formatRelativeTime } from '../../lib/format';

export function ActivityPage() {
  const { profile, unreadCount } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'listings' | 'conversations' | 'saved'>('listings');
  const [listingSubTab, setListingSubTab] = useState<'available' | 'sold'>('available');

  const { data: myListings = [] } = useQuery({
    queryKey: ['my-listings', profile?.id],
    queryFn: () => getMyListings(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const { data: conversations = [] } = useQuery({
    queryKey: ['conversations', profile?.id],
    queryFn: () => getConversations(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const { data: savedListings = [] } = useQuery({
    queryKey: ['saved-listings', profile?.id],
    queryFn: () => getSavedListings(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', profile?.id],
    queryFn: () => getNotifications(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'available' | 'sold' }) =>
      updateListingStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteListing(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
    },
  });

  const unsaveMut = useMutation({
    mutationFn: (id: string) => toggleSaveListing(profile!.id, id, true),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['saved-listings'] });
      void queryClient.invalidateQueries({ queryKey: ['saved-ids'] });
    },
  });

  const activeItems = myListings.filter((l) => l.status === 'available');
  const soldItems = myListings.filter((l) => l.status === 'sold');
  const displayedListings = listingSubTab === 'available' ? activeItems : soldItems;
  const unreadNotifs = notifications.filter((n) => !n.read_at);

  return (
    <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-8 flex flex-col gap-gutter-lg">
      {/* Header + Summary Counts (DASH-5) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="font-mono text-xs text-dark-primary uppercase">MY ACTIVITY</span>
          <h1 className="font-headline text-3xl font-semibold text-dark-on-surface">
            Listings, chats & saved gear
          </h1>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="px-4 py-2.5 rounded-md bg-dark-surface-container-low border border-dark-outline-variant">
            <span className="font-mono text-[11px] text-dark-on-surface-variant block">ACTIVE</span>
            <span className="font-headline text-xl font-bold tabular-nums">{activeItems.length}</span>
          </div>
          <div className="px-4 py-2.5 rounded-md bg-dark-surface-container-low border border-dark-outline-variant">
            <span className="font-mono text-[11px] text-dark-on-surface-variant block">SOLD</span>
            <span className="font-headline text-xl font-bold tabular-nums">{soldItems.length}</span>
          </div>
          <div className="px-4 py-2.5 rounded-md bg-dark-surface-container-low border border-dark-outline-variant">
            <span className="font-mono text-[11px] text-dark-on-surface-variant block">UNREAD</span>
            <span className="font-headline text-xl font-bold text-dark-primary tabular-nums">
              {unreadCount}
            </span>
          </div>
        </div>
      </div>

      {/* Moderation / System Notifications */}
      {unreadNotifs.length > 0 && (
        <div className="flex flex-col gap-2">
          {unreadNotifs.map((n) => (
            <div
              key={n.id}
              className="p-3.5 rounded-md bg-dark-surface-container border border-warning/50 flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <Bell className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-dark-on-surface">{n.title}</p>
                  <p className="text-xs text-dark-on-surface-variant">{n.body}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  void markNotificationRead(n.id).then(() =>
                    queryClient.invalidateQueries({ queryKey: ['notifications'] })
                  )
                }
                className="font-mono text-xs text-dark-primary hover:underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Primary Tabs (DASH-1) */}
      <div className="inline-flex self-start p-1 rounded-full bg-dark-surface-container-low border border-dark-outline-variant">
        {(
          [
            { id: 'listings', label: `My Listings (${myListings.length})` },
            { id: 'conversations', label: `Conversations (${conversations.length})` },
            { id: 'saved', label: `Saved (${savedListings.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors duration-state-change ${
              tab === t.id
                ? 'bg-dark-inverse-surface text-dark-inverse-on-surface'
                : 'text-dark-on-surface-variant hover:text-dark-on-surface'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: My Listings */}
      {tab === 'listings' && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setListingSubTab('available')}
                className={`px-3 py-1.5 rounded text-xs font-mono ${
                  listingSubTab === 'available'
                    ? 'bg-dark-primary-container text-dark-on-primary-container'
                    : 'bg-dark-surface-container border border-dark-outline-variant text-dark-on-surface-variant'
                }`}
              >
                ACTIVE ({activeItems.length})
              </button>
              <button
                type="button"
                onClick={() => setListingSubTab('sold')}
                className={`px-3 py-1.5 rounded text-xs font-mono ${
                  listingSubTab === 'sold'
                    ? 'bg-dark-primary-container text-dark-on-primary-container'
                    : 'bg-dark-surface-container border border-dark-outline-variant text-dark-on-surface-variant'
                }`}
              >
                SOLD ({soldItems.length})
              </button>
            </div>
            <Link
              to="/sell"
              className="px-3.5 py-2 rounded bg-dark-inverse-surface text-dark-inverse-on-surface text-xs font-medium"
            >
              + New Listing
            </Link>
          </div>

          {displayedListings.length === 0 ? (
            <div className="p-8 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant text-center text-sm text-dark-on-surface-variant">
              No {listingSubTab === 'available' ? 'active' : 'sold'} listings yet.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {displayedListings.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-16 h-12 rounded bg-dark-surface-container border border-dark-outline-variant overflow-hidden shrink-0">
                      {(item.cover_thumb_path || item.cover_storage_path) && (
                        <img
                          src={item.cover_thumb_path || item.cover_storage_path || ''}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link
                        to={`/listings/${item.id}`}
                        className="text-sm font-semibold text-dark-on-surface hover:text-dark-primary truncate block"
                      >
                        {item.title}
                      </Link>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-dark-on-surface-variant">
                        <span className="text-dark-on-surface tabular-nums">
                          {formatInr(item.price_inr)}
                        </span>
                        <span>• {formatRelativeTime(item.created_at)}</span>
                        <span>• {item.conversation_count || 0} chats</span>
                        {item.moderation_status === 'removed' && (
                          <span className="text-dark-error">• REMOVED BY MODERATOR</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {item.moderation_status !== 'removed' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Link
                        to={`/listings/${item.id}/edit`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-dark-surface-container-high border border-dark-outline-variant text-xs"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          statusMut.mutate({
                            id: item.id,
                            status: item.status === 'available' ? 'sold' : 'available',
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-dark-primary-container text-dark-on-primary-container text-xs"
                      >
                        {item.status === 'available' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark Sold</span>
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Relist</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('Delete this listing?')) {
                            deleteMut.mutate(item.id);
                          }
                        }}
                        aria-label={`Delete ${item.title}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-dark-error-container/30 border border-dark-error/40 text-dark-error text-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Conversations */}
      {tab === 'conversations' && (
        <div className="flex flex-col gap-3">
          {conversations.length === 0 ? (
            <div className="p-8 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant text-center text-sm text-dark-on-surface-variant">
              No conversations started yet.
            </div>
          ) : (
            conversations.map((c) => (
              <Link
                key={c.id}
                to={`/inbox/${c.id}`}
                className="p-4 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant hover:border-accent flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MessageSquare className="w-5 h-5 text-dark-primary shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-dark-on-surface truncate">
                      {c.other_user?.full_name || 'Student'} —{' '}
                      <span className="font-normal text-dark-primary">
                        {c.listing?.title || 'Listing removed'}
                      </span>
                    </p>
                    <p className="text-xs text-dark-on-surface-variant truncate">
                      {c.last_message_preview || 'No messages yet'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {(c.unread_count || 0) > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container font-mono text-xs tabular-nums">
                      {c.unread_count} new
                    </span>
                  )}
                  <span className="font-mono text-xs text-dark-on-surface-variant">
                    {formatRelativeTime(c.last_message_at || c.created_at)}
                  </span>
                </div>
              </Link>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Saved Listings */}
      {tab === 'saved' && (
        <div className="flex flex-col gap-3">
          {savedListings.length === 0 ? (
            <div className="p-8 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant text-center text-sm text-dark-on-surface-variant">
              You haven't saved any listings yet. Tap the heart icon on any item to bookmark it here.
            </div>
          ) : (
            savedListings.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex items-center justify-between gap-4"
              >
                <Link to={`/listings/${item.id}`} className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-dark-on-surface hover:text-dark-primary truncate">
                      {item.title}
                    </span>
                    {item.deleted_at || item.moderation_status === 'removed' ? (
                      <span className="px-2 py-0.5 rounded bg-dark-error-container text-dark-on-error-container font-mono text-[10px]">
                        REMOVED
                      </span>
                    ) : item.status === 'sold' ? (
                      <span className="px-2 py-0.5 rounded bg-warning/20 text-warning font-mono text-[10px]">
                        SOLD
                      </span>
                    ) : null}
                  </div>
                  <p className="font-mono text-xs text-dark-on-surface-variant tabular-nums">
                    {formatInr(item.price_inr)} • {item.category_name}
                  </p>
                </Link>
                <button
                  type="button"
                  onClick={() => unsaveMut.mutate(item.id)}
                  aria-label="Unsave"
                  className="p-2 rounded bg-dark-surface-container border border-dark-outline-variant text-dark-primary"
                >
                  <Heart className="w-4 h-4 fill-current" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
