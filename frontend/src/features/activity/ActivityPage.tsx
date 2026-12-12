import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Bookmark,
  CheckCircle2,
  Edit3,
  Heart,
  LayoutDashboard,
  MessageSquare,
  Package,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
} from 'lucide-react';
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
import { formatInr, formatRelativeTime, getInitials } from '../../lib/format';

type RailView = 'overview' | 'listings' | 'conversations' | 'saved';

export function ActivityPage() {
  const { profile, unreadCount } = useAuth();
  const queryClient = useQueryClient();
  const [view, setView] = useState<RailView>('overview');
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
      void queryClient.invalidateQueries({ queryKey: ['landing-preview-listings'] });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteListing(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['landing-preview-listings'] });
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

  const railItems: Array<{ id: RailView; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'My Activity', icon: LayoutDashboard },
    { id: 'listings', label: 'My Listings', icon: Package },
    { id: 'conversations', label: 'My Conversations', icon: MessageSquare },
    { id: 'saved', label: 'Saved Listings', icon: Bookmark },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Navigation Rail (horizontal scrollable pills on mobile/tablet, vertical rail on desktop) */}
        <aside className="lg:col-span-3 rounded-panel bg-surface border border-border-subtle shadow-card p-2 sm:p-3 flex flex-row lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible">
          {railItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`shrink-0 whitespace-nowrap flex items-center gap-2.5 lg:gap-3 px-3.5 lg:px-4 py-2.5 lg:py-3 rounded-control text-xs sm:text-sm font-semibold transition-colors text-left ${
                  active
                    ? 'bg-brand text-white'
                    : 'text-ink-body hover:bg-surface-soft hover:text-ink'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="hidden lg:block my-2 border-t border-border-subtle" />

          <Link
            to="/profile"
            className="shrink-0 whitespace-nowrap flex items-center gap-2.5 lg:gap-3 px-3.5 lg:px-4 py-2.5 lg:py-3 rounded-control text-xs sm:text-sm font-semibold text-ink-body hover:bg-surface-soft hover:text-ink transition-colors"
          >
            <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Profile Settings</span>
          </Link>
        </aside>

        {/* Main Right Dashboard */}
        <div className="lg:col-span-9 flex flex-col gap-6">
          {/* Header + User Chip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-[28px] font-bold text-ink tracking-tight">My Activity</h1>
              <p className="text-sm text-ink-secondary">
                Track your campus listings, conversations, and saved items.
              </p>
            </div>

            {profile && (
              <div className="inline-flex items-center gap-3 px-4 py-2.5 rounded-panel bg-surface border border-border-subtle shadow-card self-start">
                <div className="w-9 h-9 rounded-full bg-brand text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {getInitials(profile.full_name)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink truncate">{profile.full_name}</p>
                  <p className="text-xs text-ink-muted truncate">
                    {profile.academic_year} • {profile.department}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Moderation / System Notifications */}
          {unreadNotifs.length > 0 && (
            <div className="flex flex-col gap-2.5">
              {unreadNotifs.map((n) => (
                <div
                  key={n.id}
                  className="p-4 rounded-card bg-surface border border-brand/30 shadow-card flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-brand-tint text-brand flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-ink">{n.title}</p>
                      <p className="text-xs text-ink-secondary mt-0.5">{n.body}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void markNotificationRead(n.id).then(() =>
                        queryClient.invalidateQueries({ queryKey: ['notifications'] })
                      )
                    }
                    className="text-xs font-semibold text-brand hover:underline shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* 3 Stat Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => setView('listings')}
              className="p-5 rounded-card bg-surface border border-border-subtle shadow-card hover:shadow-card-hover transition-shadow flex items-center gap-4 text-left"
            >
              <div className="w-12 h-12 rounded-full bg-brand-tint text-brand flex items-center justify-center shrink-0">
                <Package className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-2xl font-extrabold text-ink tabular-nums">{myListings.length}</p>
                <p className="text-xs font-medium text-ink-secondary">
                  My Listings ({activeItems.length} active • {soldItems.length} sold)
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setView('conversations')}
              className="p-5 rounded-card bg-surface border border-border-subtle shadow-card hover:shadow-card-hover transition-shadow flex items-center gap-4 text-left"
            >
              <div className="w-12 h-12 rounded-full bg-brand-tint text-brand flex items-center justify-center shrink-0">
                <MessageSquare className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-2xl font-extrabold text-ink tabular-nums">
                  {conversations.length}
                </p>
                <p className="text-xs font-medium text-ink-secondary">
                  Conversations {unreadCount > 0 ? `(${unreadCount} unread)` : ''}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setView('saved')}
              className="p-5 rounded-card bg-surface border border-border-subtle shadow-card hover:shadow-card-hover transition-shadow flex items-center gap-4 text-left"
            >
              <div className="w-12 h-12 rounded-full bg-brand-tint text-brand flex items-center justify-center shrink-0">
                <Bookmark className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-2xl font-extrabold text-ink tabular-nums">
                  {savedListings.length}
                </p>
                <p className="text-xs font-medium text-ink-secondary">Saved Items</p>
              </div>
            </button>
          </div>

          {/* My Listings Section */}
          {(view === 'overview' || view === 'listings') && (
            <section className="rounded-panel bg-surface border border-border-subtle shadow-card p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-bold text-ink">My Listings</h2>
                  <div className="inline-flex rounded-full bg-surface-muted p-1">
                    <button
                      type="button"
                      onClick={() => setListingSubTab('available')}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                        listingSubTab === 'available'
                          ? 'bg-brand text-white'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      Active ({activeItems.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setListingSubTab('sold')}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                        listingSubTab === 'sold'
                          ? 'bg-brand text-white'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      Sold ({soldItems.length})
                    </button>
                  </div>
                </div>

                <Link
                  to="/sell"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-control bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New Listing</span>
                </Link>
              </div>

              {displayedListings.length === 0 ? (
                <div className="p-8 rounded-card bg-surface-soft border border-border-subtle text-center text-sm text-ink-secondary">
                  No {listingSubTab === 'available' ? 'active' : 'sold'} listings yet.
                </div>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {displayedListings.map((item) => (
                    <div
                      key={item.id}
                      className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-16 h-12 rounded-control bg-surface-muted border border-border-subtle overflow-hidden shrink-0">
                          {(item.cover_thumb_path || item.cover_storage_path) && (
                            <img
                              src={item.cover_thumb_path || item.cover_storage_path || ''}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Link
                              to={`/listings/${item.id}`}
                              className="text-sm font-semibold text-ink hover:text-brand truncate"
                            >
                              {item.title}
                            </Link>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                                item.status === 'available'
                                  ? 'bg-status-available-bg text-status-available-text'
                                  : 'bg-status-sold-bg text-status-sold-text'
                              }`}
                            >
                              {item.status === 'available' ? 'Available' : 'Sold'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary mt-0.5">
                            <span className="font-bold text-brand tabular-nums">
                              {formatInr(item.price_inr)}
                            </span>
                            <span>• {formatRelativeTime(item.created_at)}</span>
                            <span>• {item.conversation_count || 0} chats</span>
                            {item.moderation_status === 'removed' && (
                              <span className="text-status-sold-text font-semibold">
                                • Removed by moderator
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {item.moderation_status !== 'removed' && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Link
                            to={`/listings/${item.id}/edit`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-control bg-surface border border-border-subtle hover:border-brand/40 text-xs font-medium text-ink-body"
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
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-control bg-brand-tint text-brand hover:bg-brand-blush text-xs font-semibold transition-colors"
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
                            className="inline-flex items-center justify-center p-2 rounded-control bg-status-sold-bg text-status-sold-text hover:opacity-85 text-xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Recent Conversations Section */}
          {(view === 'overview' || view === 'conversations') && (
            <section className="rounded-panel bg-surface border border-border-subtle shadow-card p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-ink">Recent Conversations</h2>
                <Link to="/inbox" className="text-xs font-semibold text-brand hover:underline">
                  Open Messages →
                </Link>
              </div>

              {conversations.length === 0 ? (
                <div className="p-8 rounded-card bg-surface-soft border border-border-subtle text-center text-sm text-ink-secondary">
                  No conversations started yet.
                </div>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {conversations.map((c) => (
                    <Link
                      key={c.id}
                      to={`/inbox/${c.id}`}
                      className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4 hover:bg-surface-soft/70 rounded-control px-2 -mx-2 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-brand-tint text-brand flex items-center justify-center text-xs font-bold shrink-0">
                          {getInitials(c.other_user?.full_name || 'S')}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink truncate">
                            {c.other_user?.full_name || 'Student'}{' '}
                            <span className="font-normal text-brand">
                              — {c.listing?.title || 'Listing removed'}
                            </span>
                          </p>
                          <p className="text-xs text-ink-secondary truncate mt-0.5">
                            {c.last_message_preview || 'No messages yet'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        {(c.unread_count || 0) > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-brand text-white text-[11px] font-bold tabular-nums">
                            {c.unread_count} new
                          </span>
                        )}
                        <span className="text-xs text-ink-muted">
                          {formatRelativeTime(c.last_message_at || c.created_at)}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Saved Listings Section */}
          {(view === 'overview' || view === 'saved') && (
            <section className="rounded-panel bg-surface border border-border-subtle shadow-card p-5 sm:p-6 flex flex-col gap-4">
              <h2 className="text-lg font-bold text-ink">Saved Listings</h2>

              {savedListings.length === 0 ? (
                <div className="p-8 rounded-card bg-surface-soft border border-border-subtle text-center text-sm text-ink-secondary">
                  You haven&apos;t saved any listings yet. Tap the heart icon on any item to bookmark it here.
                </div>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {savedListings.map((item) => (
                    <div
                      key={item.id}
                      className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                    >
                      <Link to={`/listings/${item.id}`} className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-ink hover:text-brand truncate">
                            {item.title}
                          </span>
                          {item.deleted_at || item.moderation_status === 'removed' ? (
                            <span className="px-2 py-0.5 rounded-full bg-status-sold-bg text-status-sold-text text-[11px] font-semibold">
                              Removed
                            </span>
                          ) : item.status === 'sold' ? (
                            <span className="px-2 py-0.5 rounded-full bg-status-sold-bg text-status-sold-text text-[11px] font-semibold">
                              Sold
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-status-available-bg text-status-available-text text-[11px] font-semibold">
                              Available
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
                          <span className="font-bold text-brand">{formatInr(item.price_inr)}</span> •{' '}
                          {item.category_name}
                        </p>
                      </Link>
                      <button
                        type="button"
                        onClick={() => unsaveMut.mutate(item.id)}
                        aria-label="Unsave"
                        className="p-2 rounded-control bg-brand-tint text-brand hover:bg-brand-blush transition-colors"
                      >
                        <Heart className="w-4 h-4 fill-current" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
