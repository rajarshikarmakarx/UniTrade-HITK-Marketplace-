import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  ChevronDown,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  PlusCircle,
  Search,
  Shield,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { getInitials } from '../lib/format';
import { getNotifications, markNotificationRead } from '../lib/marketplaceApi';
import { BrandMark } from './BrandMark';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, unreadCount, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', profile?.id],
    queryFn: () => getNotifications(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const unreadNotifs = notifications.filter((n) => !n.read_at);

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink overflow-x-hidden">
      {/* Global 72px Navigation Bar (matches mainpage.png: no navbar searchbox) */}
      <header className="sticky top-0 z-40 w-full h-[72px] bg-[#FAF4F2]/95 backdrop-blur border-b border-border-subtle/50">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left Cluster: Brand + Primary Links */}
          <div className="flex items-center gap-8">
            <Link to="/" className="shrink-0">
              <BrandMark size={30} />
            </Link>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
              <NavLink
                to="/browse"
                className={({ isActive }) =>
                  `text-sm font-semibold text-brand hover:text-brand-hover transition-colors ${
                    isActive ? 'underline underline-offset-4' : ''
                  }`
                }
              >
                Marketplace
              </NavLink>
              <NavLink
                to={profile ? '/inbox' : '/login?redirect=/inbox'}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-hover transition-colors ${
                    isActive ? 'underline underline-offset-4' : ''
                  }`
                }
              >
                <span>Messages</span>
                {profile && unreadCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-brand text-white text-[11px] font-bold tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
              <NavLink
                to={profile ? '/activity' : '/login?redirect=/activity'}
                className={({ isActive }) =>
                  `text-sm font-semibold text-brand hover:text-brand-hover transition-colors ${
                    isActive ? 'underline underline-offset-4' : ''
                  }`
                }
              >
                My Activity
              </NavLink>
              <a
                href="/#about-section"
                className="text-sm font-semibold text-brand hover:text-brand-hover transition-colors"
              >
                About
              </a>
              {profile?.is_admin && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-hover transition-colors ${
                      isActive ? 'underline underline-offset-4' : ''
                    }`
                  }
                >
                  <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Admin</span>
                </NavLink>
              )}
            </nav>
          </div>

          {/* Right Cluster: Notification Bell + Avatar Dropdown / Auth */}
          <div className="flex items-center gap-3">
            {profile ? (
              <>
                {/* Notification Bell */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen((o) => !o);
                      setMenuOpen(false);
                    }}
                    aria-label="Notifications"
                    className="relative inline-flex items-center justify-center w-9 h-9 rounded-full text-ink-body hover:bg-surface-muted transition-colors"
                  >
                    <Bell className="w-5 h-5" aria-hidden="true" />
                    {unreadNotifs.length > 0 && (
                      <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-brand" />
                    )}
                  </button>

                  {notifOpen && (
                    <div
                      onMouseLeave={() => setNotifOpen(false)}
                      className="absolute right-0 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-[16px] bg-surface border border-border-subtle shadow-card-hover p-3 z-50"
                    >
                      <p className="text-xs font-bold text-ink pb-2 border-b border-border-subtle">
                        Notifications
                      </p>
                      {unreadNotifs.length === 0 ? (
                        <p className="py-4 text-xs text-ink-secondary text-center">
                          You&apos;re all caught up!
                        </p>
                      ) : (
                        <div className="divide-y divide-border-subtle max-h-60 overflow-y-auto">
                          {unreadNotifs.map((n) => (
                            <div key={n.id} className="py-2.5 flex flex-col gap-1">
                              <p className="text-xs font-bold text-ink">{n.title}</p>
                              <p className="text-xs text-ink-body">{n.body}</p>
                              <button
                                type="button"
                                onClick={() =>
                                  void markNotificationRead(n.id).then(() =>
                                    queryClient.invalidateQueries({ queryKey: ['notifications'] })
                                  )
                                }
                                className="self-end text-[11px] font-semibold text-brand hover:underline"
                              >
                                Dismiss
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* User Avatar + Chevron Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen((o) => !o);
                      setNotifOpen(false);
                    }}
                    aria-label="Open profile menu"
                    aria-expanded={menuOpen}
                    className="inline-flex items-center gap-1.5 rounded-full hover:opacity-90 transition-opacity"
                  >
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-brand text-white text-xs font-bold">
                      {getInitials(profile.full_name)}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-ink-secondary" aria-hidden="true" />
                  </button>
                  {menuOpen && (
                    <div
                      onMouseLeave={() => setMenuOpen(false)}
                      className="absolute right-0 mt-2 w-56 rounded-[16px] bg-surface border border-border-subtle shadow-card-hover p-1.5 z-50"
                    >
                      <div className="px-3 py-2 border-b border-border-subtle">
                        <p className="text-sm font-bold text-ink truncate">
                          {profile.full_name}
                        </p>
                        <p className="text-xs text-ink-secondary truncate">
                          {profile.academic_year} • {profile.department}
                        </p>
                      </div>
                      <Link
                        to="/activity"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-ink-body hover:bg-surface-muted rounded-control"
                      >
                        <Activity className="w-4 h-4 text-brand" aria-hidden="true" />
                        <span>My Activity</span>
                      </Link>
                      <Link
                        to="/inbox"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-ink-body hover:bg-surface-muted rounded-control"
                      >
                        <MessageSquare className="w-4 h-4 text-brand" aria-hidden="true" />
                        <span>Messages</span>
                      </Link>
                      <Link
                        to="/profile"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-ink-body hover:bg-surface-muted rounded-control"
                      >
                        <User className="w-4 h-4 text-brand" aria-hidden="true" />
                        <span>Profile Settings</span>
                      </Link>
                      {profile.is_admin && (
                        <Link
                          to="/admin"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2 px-3 py-2 text-sm font-semibold text-brand hover:bg-brand-tint rounded-control"
                        >
                          <Shield className="w-4 h-4" aria-hidden="true" />
                          <span>Admin Console</span>
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void logout().then(() => navigate('/login'));
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-status-sold-text hover:bg-status-sold-bg rounded-control text-left"
                      >
                        <LogOut className="w-4 h-4" aria-hidden="true" />
                        <span>Log out</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="hidden md:flex items-center gap-2.5">
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-control bg-surface border border-border-subtle text-sm font-semibold text-ink hover:bg-surface-muted transition-colors"
                >
                  Log in
                </Link>
                <Link
                  to="/login?redirect=/sell"
                  className="px-4 py-2 rounded-control bg-brand text-white text-sm font-semibold hover:bg-brand-hover transition-colors"
                >
                  Sell Something
                </Link>
              </div>
            )}

            {/* Mobile Hamburger Menu (< 768px) */}
            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              aria-label="Toggle mobile menu"
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-control border border-border-subtle bg-surface text-ink"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="md:hidden bg-surface border-b border-border-subtle px-4 py-4 flex flex-col gap-1.5 shadow-card-hover">
            <Link
              to="/browse"
              onClick={() => setMobileNavOpen(false)}
              className="px-3 py-2 rounded-control text-sm font-semibold text-brand hover:bg-surface-muted"
            >
              Marketplace
            </Link>
            <Link
              to={profile ? '/sell' : '/login?redirect=/sell'}
              onClick={() => setMobileNavOpen(false)}
              className="px-3 py-2 rounded-control text-sm font-semibold text-brand hover:bg-surface-muted"
            >
              Sell Something
            </Link>
            <Link
              to={profile ? '/inbox' : '/login?redirect=/inbox'}
              onClick={() => setMobileNavOpen(false)}
              className="px-3 py-2 rounded-control text-sm font-semibold text-brand hover:bg-surface-muted flex items-center justify-between"
            >
              <span>Messages</span>
              {profile && unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-brand text-white text-xs font-bold">
                  {unreadCount}
                </span>
              )}
            </Link>
            <Link
              to={profile ? '/activity' : '/login?redirect=/activity'}
              onClick={() => setMobileNavOpen(false)}
              className="px-3 py-2 rounded-control text-sm font-semibold text-brand hover:bg-surface-muted"
            >
              My Activity
            </Link>
            {!profile && (
              <Link
                to="/login"
                onClick={() => setMobileNavOpen(false)}
                className="mt-1 px-4 py-2.5 rounded-control bg-brand text-white text-sm font-semibold text-center"
              >
                Log in
              </Link>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-20 md:pb-0">{children}</main>

      {/* Mobile Bottom Navigation Bar (< 768px) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-surface/95 backdrop-blur border-t border-border-subtle px-2 flex items-center justify-around"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] text-[11px] font-semibold transition-colors ${
              isActive ? 'text-brand' : 'text-ink-secondary'
            }`
          }
        >
          <Home className="w-5 h-5" aria-hidden="true" />
          <span>Home</span>
        </NavLink>
        <NavLink
          to="/browse"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] text-[11px] font-semibold transition-colors ${
              isActive ? 'text-brand' : 'text-ink-secondary'
            }`
          }
        >
          <Search className="w-5 h-5" aria-hidden="true" />
          <span>Browse</span>
        </NavLink>
        <NavLink
          to={profile ? '/sell' : '/login?redirect=/sell'}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] text-[11px] font-semibold transition-colors ${
              isActive ? 'text-brand' : 'text-ink-secondary'
            }`
          }
        >
          <PlusCircle className="w-5 h-5 text-brand" aria-hidden="true" />
          <span>Sell</span>
        </NavLink>
        <NavLink
          to={profile ? '/inbox' : '/login?redirect=/inbox'}
          className={({ isActive }) =>
            `relative flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] text-[11px] font-semibold transition-colors ${
              isActive ? 'text-brand' : 'text-ink-secondary'
            }`
          }
        >
          <MessageSquare className="w-5 h-5" aria-hidden="true" />
          {profile && unreadCount > 0 && (
            <span className="absolute top-1 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-brand text-white text-[10px] font-bold leading-4 text-center tabular-nums">
              {unreadCount}
            </span>
          )}
          <span>Messages</span>
        </NavLink>
        <NavLink
          to={profile ? '/activity' : '/login?redirect=/activity'}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] text-[11px] font-semibold transition-colors ${
              isActive ? 'text-brand' : 'text-ink-secondary'
            }`
          }
        >
          <Activity className="w-5 h-5" aria-hidden="true" />
          <span>Activity</span>
        </NavLink>
      </nav>
    </div>
  );
}
