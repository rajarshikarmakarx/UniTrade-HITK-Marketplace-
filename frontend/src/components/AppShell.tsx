import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ChevronDown,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Plus,
  Shield,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { getInitials } from '../lib/format';
import { getNotifications } from '../lib/marketplaceApi';
import { BrandMark } from './BrandMark';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, unreadCount, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', profile?.id],
    queryFn: () => getNotifications(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const unreadNotifs = notifications.filter((n) => !n.read_at);

  const isBrowseActive =
    location.pathname === '/' ||
    location.pathname.startsWith('/browse') ||
    location.pathname.startsWith('/search') ||
    location.pathname.startsWith('/category') ||
    (location.pathname.startsWith('/listings/') && !location.pathname.endsWith('/edit'));

  const isMessagesActive = location.pathname.startsWith('/inbox');

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink overflow-x-hidden">
      {/* Global 70px Navigation Bar */}
      <header className="sticky top-0 z-40 w-full h-[70px] bg-surface/95 backdrop-blur border-b border-border-subtle">
        <div className="max-w-[1200px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Brand */}
          <Link to="/" className="shrink-0">
            <BrandMark size={32} />
          </Link>

          {/* Right Cluster: Browse + Messages + List an item + Account */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <nav aria-label="Primary" className="hidden md:flex items-center gap-1.5">
              <Link
                to="/browse"
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-control text-[13px] font-semibold transition-colors ${
                  isBrowseActive
                    ? 'bg-sage text-navy'
                    : 'text-ink-body hover:bg-surface-soft hover:text-navy'
                }`}
              >
                <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                <span>Browse</span>
              </Link>

              <Link
                to={profile ? '/inbox' : '/login?redirect=/inbox'}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-control text-[13px] font-semibold transition-colors ${
                  isMessagesActive
                    ? 'bg-sage text-navy'
                    : 'text-ink-body hover:bg-surface-soft hover:text-navy'
                }`}
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Messages</span>
                {profile && unreadCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-navy text-accent text-[11px] font-bold tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </Link>
            </nav>

            <Link
              to={profile ? '/sell' : '/login?redirect=/sell'}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-control bg-accent hover:bg-accent-hover text-navy text-[13px] font-semibold transition-colors"
            >
              <Plus className="w-4 h-4 stroke-[2.25]" aria-hidden="true" />
              <span>List an item</span>
            </Link>

            {profile ? (
              <div className="relative pl-1">
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label="Open profile menu"
                  aria-expanded={menuOpen}
                  className="relative inline-flex items-center gap-1 rounded-full hover:opacity-90 transition-opacity"
                >
                  <span className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-navy text-accent text-xs font-bold">
                    {getInitials(profile.full_name)}
                    {unreadNotifs.length > 0 && (
                      <span
                        title="Unread account alert"
                        className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#E11D48] ring-2 ring-surface"
                      />
                    )}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-ink-secondary" aria-hidden="true" />
                </button>

                {menuOpen && (
                  <div
                    onMouseLeave={() => setMenuOpen(false)}
                    className="absolute right-0 mt-2 w-56 rounded-card bg-surface border border-border-subtle shadow-card-hover p-1.5 z-50"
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
                      className="flex items-center justify-between gap-2 px-3 py-2 text-sm text-ink-body hover:bg-surface-soft rounded-control"
                    >
                      <span className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-navy" aria-hidden="true" />
                        <span>My Activity</span>
                      </span>
                      {unreadNotifs.length > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-navy text-accent text-[10px] font-bold leading-[18px] text-center tabular-nums">
                          {unreadNotifs.length}
                        </span>
                      )}
                    </Link>
                    <Link
                      to="/inbox"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 text-sm text-ink-body hover:bg-surface-soft rounded-control"
                    >
                      <MessageCircle className="w-4 h-4 text-navy" aria-hidden="true" />
                      <span>Messages</span>
                    </Link>
                    <Link
                      to="/profile"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 text-sm text-ink-body hover:bg-surface-soft rounded-control"
                    >
                      <User className="w-4 h-4 text-navy" aria-hidden="true" />
                      <span>Profile Settings</span>
                    </Link>
                    {profile.is_admin && (
                      <Link
                        to="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-sm font-semibold text-sage-text hover:bg-sage rounded-control"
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
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-control border border-border-subtle bg-surface text-[12px] sm:text-[13px] font-semibold text-navy hover:bg-surface-soft transition-colors"
              >
                Log in
              </Link>
            )}

            {/* Mobile Hamburger Menu (< 768px) */}
            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              aria-label="Toggle mobile menu"
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-control border border-border-subtle bg-surface text-navy"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="md:hidden bg-surface border-b border-border-subtle px-4 py-3 flex flex-col gap-1 shadow-card-hover">
            <Link
              to="/browse"
              onClick={() => setMobileNavOpen(false)}
              className="px-3 py-2 rounded-control text-sm font-semibold text-navy hover:bg-surface-soft"
            >
              Browse
            </Link>
            <Link
              to={profile ? '/sell' : '/login?redirect=/sell'}
              onClick={() => setMobileNavOpen(false)}
              className="px-3 py-2 rounded-control text-sm font-semibold text-navy hover:bg-surface-soft"
            >
              + List an item
            </Link>
            <Link
              to={profile ? '/inbox' : '/login?redirect=/inbox'}
              onClick={() => setMobileNavOpen(false)}
              className="px-3 py-2 rounded-control text-sm font-semibold text-navy hover:bg-surface-soft flex items-center justify-between"
            >
              <span>Messages</span>
              {profile && unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-navy text-accent text-xs font-bold">
                  {unreadCount}
                </span>
              )}
            </Link>
            <Link
              to={profile ? '/activity' : '/login?redirect=/activity'}
              onClick={() => setMobileNavOpen(false)}
              className="px-3 py-2 rounded-control text-sm font-semibold text-navy hover:bg-surface-soft"
            >
              My Activity
            </Link>
            {!profile && (
              <Link
                to="/login"
                onClick={() => setMobileNavOpen(false)}
                className="mt-1 px-4 py-2.5 rounded-control bg-navy text-white text-sm font-semibold text-center"
              >
                Log in
              </Link>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-20 md:pb-0">{children}</main>

      {/* Global Dark Navy Footer */}
      <footer className="hidden md:block bg-navy text-white mt-auto">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between gap-4">
          <BrandMark size={30} variant="dark" />
          <p className="inline-flex items-center gap-1.5 text-[13px] text-[#C8CAD8]">
            <MapPin className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
            <span>Made for campus trades. Pay in person, never online.</span>
          </p>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (< 768px) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-surface/85 backdrop-blur-md border-t border-border-subtle/80 px-2 flex items-center justify-around"
      >
        <NavLink
          to="/browse"
          className={() =>
            `flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] text-[11px] font-semibold transition-colors ${
              isBrowseActive ? 'text-navy' : 'text-ink-secondary'
            }`
          }
        >
          <LayoutGrid className="w-5 h-5" aria-hidden="true" />
          <span>Browse</span>
        </NavLink>
        <NavLink
          to={profile ? '/sell' : '/login?redirect=/sell'}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] text-[11px] font-semibold transition-colors ${
              isActive ? 'text-navy' : 'text-ink-secondary'
            }`
          }
        >
          <span className="w-6 h-6 rounded-md bg-accent text-navy flex items-center justify-center">
            <Plus className="w-4 h-4" aria-hidden="true" />
          </span>
          <span>List</span>
        </NavLink>
        <NavLink
          to={profile ? '/inbox' : '/login?redirect=/inbox'}
          className={({ isActive }) =>
            `relative flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] text-[11px] font-semibold transition-colors ${
              isActive ? 'text-navy' : 'text-ink-secondary'
            }`
          }
        >
          <MessageCircle className="w-5 h-5" aria-hidden="true" />
          {profile && unreadCount > 0 && (
            <span className="absolute top-1 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-navy text-accent text-[10px] font-bold leading-4 text-center tabular-nums">
              {unreadCount}
            </span>
          )}
          <span>Messages</span>
        </NavLink>
        <NavLink
          to={profile ? '/activity' : '/login?redirect=/activity'}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] text-[11px] font-semibold transition-colors ${
              isActive ? 'text-navy' : 'text-ink-secondary'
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
