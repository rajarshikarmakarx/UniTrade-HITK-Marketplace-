import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Home,
  LogOut,
  MessageSquare,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { isDemoMode } from '../lib/authStorage';
import { getInitials } from '../lib/format';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, unreadCount, logout } = useAuth();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  return (
    <div className="min-h-screen flex flex-col bg-dark-surface text-dark-on-surface">
      {/* Top Announcement Strip */}
      <div className="w-full bg-dark-surface-container-lowest border-b border-dark-outline-variant/50 py-1.5 px-gutter-md">
        <div className="max-w-6xl mx-auto flex items-center justify-center gap-gutter-sm">
          <ShieldCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
          <p className="font-mono text-xs text-dark-on-surface-variant text-center">
            Verified @heritageit.edu.in campus marketplace — Zero listing fees for students
            {isDemoMode ? ' • LOCAL DEMO MODE' : ''}
          </p>
        </div>
      </div>

      {/* Desktop / Tablet Sticky Navigation Header */}
      <header className="sticky top-0 z-40 w-full border-b border-dark-outline-variant bg-dark-surface/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-3 flex items-center justify-between gap-gutter-md">
          <Link to="/" className="flex items-center gap-gutter-sm shrink-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-dark-surface-container-high border border-dark-outline-variant font-mono text-xs font-semibold text-dark-primary">
              [U]
            </span>
            <span className="font-headline text-lg font-semibold text-dark-on-surface">
              UniTrade
            </span>
          </Link>

          {/* Search Input (Desktop) */}
          <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-sm relative">
            <Search
              className="w-4 h-4 text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search drafter, lab coat, cycle..."
              aria-label="Search marketplace"
              className="w-full pl-9 pr-3 py-2 rounded bg-dark-surface-container-low border border-dark-outline-variant text-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:border-accent focus:outline-none"
            />
          </form>

          {/* Primary Links (Desktop) */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-5">
            <NavLink
              to="/browse"
              className={({ isActive }) =>
                `text-sm font-medium transition-colors duration-state-change ${
                  isActive
                    ? 'text-dark-on-surface'
                    : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                }`
              }
            >
              Browse
            </NavLink>
            {profile && (
              <>
                <NavLink
                  to="/inbox"
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 text-sm font-medium transition-colors duration-state-change ${
                      isActive
                        ? 'text-dark-on-surface'
                        : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                    }`
                  }
                >
                  <span>Inbox</span>
                  {unreadCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-dark-primary-container text-dark-on-primary-container font-mono text-xs tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </NavLink>
                <NavLink
                  to="/activity"
                  className={({ isActive }) =>
                    `text-sm font-medium transition-colors duration-state-change ${
                      isActive
                        ? 'text-dark-on-surface'
                        : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                    }`
                  }
                >
                  My Activity
                </NavLink>
              </>
            )}
            {profile?.is_admin && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1 text-sm font-medium transition-colors duration-state-change ${
                    isActive
                      ? 'text-dark-primary'
                      : 'text-dark-on-surface-variant hover:text-dark-primary'
                  }`
                }
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Admin</span>
              </NavLink>
            )}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-gutter-sm shrink-0">
            {!profile && (
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-3 sm:px-4 min-h-[40px] rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface text-sm font-medium hover:bg-dark-surface-container-highest transition-colors duration-state-change"
              >
                Log in
              </Link>
            )}
            <Link
              to={profile ? '/sell' : '/login?redirect=/sell'}
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 min-h-[40px] rounded bg-dark-inverse-surface text-dark-inverse-on-surface text-sm font-medium hover:opacity-90 transition-opacity duration-state-change"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{profile ? 'Sell' : 'List an Item'}</span>
            </Link>

            {profile && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label="Open profile menu"
                  aria-expanded={menuOpen}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-dark-surface-container-high border border-dark-outline-variant text-xs font-mono font-semibold text-dark-primary hover:border-accent"
                >
                  {getInitials(profile.full_name)}
                </button>
                {menuOpen && (
                  <div
                    className="absolute right-0 mt-2 w-56 rounded-md bg-dark-surface-container border border-dark-outline-variant p-1.5 shadow-xl z-50"
                    onMouseLeave={() => setMenuOpen(false)}
                  >
                    <div className="px-3 py-2 border-b border-dark-outline-variant">
                      <p className="text-sm font-semibold text-dark-on-surface truncate">
                        {profile.full_name}
                      </p>
                      <p className="font-mono text-xs text-dark-on-surface-variant truncate">
                        {profile.academic_year} • {profile.department}
                      </p>
                    </div>
                    <Link
                      to="/profile"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 text-sm text-dark-on-surface hover:bg-dark-surface-container-high rounded"
                    >
                      <User className="w-4 h-4" aria-hidden="true" />
                      <span>Profile & Settings</span>
                    </Link>
                    <Link
                      to="/activity"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 text-sm text-dark-on-surface hover:bg-dark-surface-container-high rounded"
                    >
                      <Activity className="w-4 h-4" aria-hidden="true" />
                      <span>My Activity</span>
                    </Link>
                    {profile.is_admin && (
                      <Link
                        to="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-dark-primary hover:bg-dark-surface-container-high rounded"
                      >
                        <Shield className="w-4 h-4" aria-hidden="true" />
                        <span>Moderation Console</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        void logout().then(() => navigate('/login'));
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-dark-error hover:bg-dark-surface-container-high rounded text-left"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      <span>Log out</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-20 md:pb-12">{children}</main>

      {/* Mobile Bottom Tab Bar (PRD Section 8: Home, Search, Sell, Inbox, Profile) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-dark-outline-variant bg-dark-surface-container-low/95 backdrop-blur flex items-center justify-around px-2 py-1"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center justify-center min-w-[44px] min-h-[44px] px-2 text-xs ${
              isActive ? 'text-dark-primary' : 'text-dark-on-surface-variant'
            }`
          }
        >
          <Home className="w-5 h-5" aria-hidden="true" />
          <span>Home</span>
        </NavLink>
        <NavLink
          to="/search"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center min-w-[44px] min-h-[44px] px-2 text-xs ${
              isActive ? 'text-dark-primary' : 'text-dark-on-surface-variant'
            }`
          }
        >
          <Search className="w-5 h-5" aria-hidden="true" />
          <span>Search</span>
        </NavLink>
        <NavLink
          to="/sell"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center min-w-[44px] min-h-[44px] px-2 text-xs ${
              isActive ? 'text-dark-primary' : 'text-dark-on-surface-variant'
            }`
          }
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          <span>Sell</span>
        </NavLink>
        <NavLink
          to="/inbox"
          className={({ isActive }) =>
            `relative flex flex-col items-center justify-center min-w-[44px] min-h-[44px] px-2 text-xs ${
              isActive ? 'text-dark-primary' : 'text-dark-on-surface-variant'
            }`
          }
        >
          <MessageSquare className="w-5 h-5" aria-hidden="true" />
          <span>Inbox</span>
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-dark-primary-container text-dark-on-primary-container font-mono text-[10px] leading-4 text-center tabular-nums">
              {unreadCount}
            </span>
          )}
        </NavLink>
        <NavLink
          to={profile ? '/profile' : '/login'}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center min-w-[44px] min-h-[44px] px-2 text-xs ${
              isActive ? 'text-dark-primary' : 'text-dark-on-surface-variant'
            }`
          }
        >
          <User className="w-5 h-5" aria-hidden="true" />
          <span>{profile ? 'Profile' : 'Log in'}</span>
        </NavLink>
      </nav>
    </div>
  );
}
