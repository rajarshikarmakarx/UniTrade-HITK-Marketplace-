import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Armchair,
  ArrowRight,
  Bike,
  BookOpen,
  ChevronDown,
  FlaskConical,
  Home,
  Laptop,
  LayoutGrid,
  PencilRuler,
  Search,
  Star,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { ListingCard } from '../../components/ListingCard';
import {
  getCategories,
  getSavedListingIds,
  searchListings,
  toggleSaveListing,
} from '../../lib/marketplaceApi';

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'hostel-essentials': Home,
  'engineering-drawing-kits': PencilRuler,
  'lab-essentials': FlaskConical,
  'books-academic-materials': BookOpen,
  electronics: Laptop,
  furniture: Armchair,
  cycles: Bike,
  miscellaneous: LayoutGrid,
};

const SHORT_CATEGORY_LABELS: Record<string, string> = {
  'hostel-essentials': 'Hostel Essentials',
  'engineering-drawing-kits': 'Drawing Kits',
  'lab-essentials': 'Lab Essentials',
  'books-academic-materials': 'Books',
  electronics: 'Electronics',
  furniture: 'Furniture',
  cycles: 'Cycles',
  miscellaneous: 'Misc',
};

export function LandingPage() {
  const { isAuthenticated, profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [heroSearch, setHeroSearch] = useState('');
  const [heroCategory, setHeroCategory] = useState('');

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: getCategories,
  });

  const { data: savedIds = [] } = useQuery({
    queryKey: ['saved-ids', profile?.id],
    queryFn: () => getSavedListingIds(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const {
    data: listingsData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['landing-preview-listings'],
    queryFn: () => searchListings({ sort: 'newest', page: 1, pageSize: 8 }),
  });

  const saveMutation = useMutation({
    mutationFn: ({ id, isSaved }: { id: string; isSaved: boolean }) =>
      toggleSaveListing(profile!.id, id, isSaved),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['saved-ids', profile?.id] });
      void queryClient.invalidateQueries({ queryKey: ['saved-listings', profile?.id] });
    },
  });

  const handleToggleSave = (listingId: string, isSaved: boolean) => {
    if (!profile) {
      navigate('/login?redirect=/');
      return;
    }
    saveMutation.mutate({ id: listingId, isSaved });
  };

  const navigateWithFilters = (qValue: string, categorySlug: string) => {
    const q = qValue.trim();
    if (categorySlug && !q) {
      navigate(`/category/${categorySlug}`);
      return;
    }
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    if (categorySlug) sp.set('category', categorySlug);
    const qs = sp.toString();
    navigate(qs ? `/browse?${qs}` : '/browse');
  };

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigateWithFilters(heroSearch, heroCategory);
  };

  const recentItems = (listingsData?.items || []).slice(0, 4);
  const savedSet = new Set(savedIds);

  return (
    <div className="flex flex-col">
      {/* FULL-BLEED HERO BANNER (matches mainpage.png) */}
      <section className="relative overflow-hidden bg-gradient-to-r from-[#FAF4F2] via-[#F7E8E5] to-[#F3DFDC]">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 md:py-0 md:min-h-[340px] lg:min-h-[380px] flex items-center">
          {/* Full-height Watercolor Campus Illustration (hidden on narrow mobile like Responsive Preview so buttons & title stay crisp) */}
          <div
            aria-hidden="true"
            className="hidden md:flex pointer-events-none select-none absolute inset-y-0 right-0 justify-end overflow-hidden md:max-w-[66%] lg:max-w-none"
            style={{
              maskImage: 'linear-gradient(to right, transparent 0%, black 24%, black 100%)',
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 24%, black 100%)',
            }}
          >
            <img
              src="/campus-clocktower.jpg"
              alt=""
              className="h-full w-auto max-w-none object-contain object-right-bottom mix-blend-multiply contrast-[1.04] saturate-[1.08]"
            />
          </div>

          <div className="relative z-10 w-full md:py-12 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* Left Copy & CTAs */}
            <div className="md:col-span-6 flex flex-col gap-3.5">
              <h1 className="text-[34px] sm:text-[42px] lg:text-[46px] leading-[1.08] font-extrabold tracking-[-0.025em] text-brand">
                Buy. Sell.
                <br />
                Keep it in the Trade.
              </h1>
              <p className="text-[15px] sm:text-[17px] text-[#2F2022] max-w-[330px] leading-[1.45]">
                The HITK marketplace for students, by students.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <Link
                  to="/browse"
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-control bg-brand text-white text-sm font-semibold hover:bg-brand-hover transition-colors shadow-sm"
                >
                  <span>Browse Listings</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to={isAuthenticated ? '/sell' : '/login?redirect=/sell'}
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-6 py-3 rounded-control bg-surface/90 border border-brand/45 text-ink text-sm font-semibold hover:bg-brand-tint/40 transition-colors"
                >
                  Sell Something
                </Link>
              </div>
            </div>

            {/* Center-Right Handwritten Callout floating in open rose sky left of the clocktower spire */}
            <div className="hidden lg:flex md:col-span-6 items-start justify-start self-start pt-1 pl-12">
              <div className="inline-flex items-start gap-1.5 select-none">
                <p className="font-script text-[26px] text-[#3B2628] -rotate-6 leading-tight">
                  Good things
                  <br />
                  find their
                  <br />
                  next home ♡
                </p>
                <svg
                  width="46"
                  height="64"
                  viewBox="0 0 46 64"
                  fill="none"
                  className="text-[#3B2628] -ml-1 mt-3 shrink-0"
                  aria-hidden="true"
                >
                  <path
                    d="M4 4C24 10 38 26 26 52M26 52L19 44M26 52L34 47"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SEARCH + ALL CATEGORIES ROW + MAIN CONTENT ON WARM CANVAS */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-8">
        <form
          onSubmit={handleHeroSearch}
          className="flex flex-col sm:flex-row items-stretch gap-3"
        >
          {/* Crisp White Search Input */}
          <div className="relative w-full sm:flex-1 h-12 shrink-0 flex items-center bg-surface rounded-[12px] border border-border-subtle shadow-card">
            <Search className="w-4 h-4 text-ink-muted absolute left-4" aria-hidden="true" />
            <input
              type="search"
              value={heroSearch}
              onChange={(e) => setHeroSearch(e.target.value)}
              placeholder="Search for items.."
              aria-label="Search for items"
              className="w-full h-12 pl-11 pr-4 rounded-[12px] bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
          </div>

          {/* Warm Blush-Beige All Categories Select (matches mainpage.png) */}
          <div className="relative sm:w-52 shrink-0">
            <select
              aria-label="Filter by category"
              value={heroCategory}
              onChange={(e) => {
                const next = e.target.value;
                setHeroCategory(next);
                if (next) {
                  navigateWithFilters(heroSearch, next);
                }
              }}
              className="w-full h-12 pl-4 pr-10 appearance-none rounded-[12px] bg-surface-muted border border-[#E2D6D3] shadow-card text-sm font-semibold text-brand focus:outline-none focus:border-brand cursor-pointer"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-4 h-4 text-brand pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </form>

        {/* RECENTLY ADDED (4-Column Grid) */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Star className="w-5 h-5 text-brand fill-brand" aria-hidden="true" />
              <h2 className="text-xl font-bold text-ink tracking-tight">Recently Added</h2>
            </div>
            <Link
              to="/browse"
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
            >
              <span>View all</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          {isError ? (
            <div
              role="alert"
              className="p-5 rounded-card bg-status-sold-bg border border-status-sold-text/20 text-sm text-status-sold-text font-medium"
            >
              Failed to load listings: {(error as Error)?.message || 'Server error'}
            </div>
          ) : isLoading ? (
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4 gap-5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-64 rounded-card bg-surface border border-border-subtle animate-pulse"
                />
              ))}
            </div>
          ) : recentItems.length === 0 ? (
            <div className="p-10 rounded-panel bg-surface border border-border-subtle text-center flex flex-col items-center gap-3 shadow-card">
              <p className="text-base font-bold text-ink">No listings posted yet</p>
              <p className="text-sm text-ink-secondary">
                Be the first Heritage student to list books, lab gear, or hostel essentials.
              </p>
              <Link
                to={isAuthenticated ? '/sell' : '/login?redirect=/sell'}
                className="px-5 py-2.5 rounded-control bg-brand text-white text-sm font-semibold hover:bg-brand-hover"
              >
                Sell Something
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4 gap-5">
              {recentItems.map((item) => (
                <ListingCard
                  key={item.id}
                  listing={item}
                  isSaved={savedSet.has(item.id)}
                  onToggleSave={handleToggleSave}
                />
              ))}
            </div>
          )}
        </section>

        {/* CATEGORIES STRIP */}
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-ink">Categories</h2>
          <div className="p-4 sm:p-5 rounded-panel bg-surface border border-border-subtle shadow-card grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {categories.map((cat) => {
              const IconComp = CATEGORY_ICONS[cat.slug] || LayoutGrid;
              const shortLabel = SHORT_CATEGORY_LABELS[cat.slug] || cat.name;
              return (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  className="group flex flex-col items-center justify-center gap-2.5 p-3.5 rounded-card border border-border-subtle bg-surface hover:bg-brand-tint/40 hover:border-brand/30 transition-all text-center"
                >
                  <IconComp
                    className="w-6 h-6 text-brand group-hover:scale-110 transition-transform"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-ink-body group-hover:text-brand leading-tight">
                    {shortLabel}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* ABOUT / FOOTER CALLOUT */}
        <footer
          id="about-section"
          className="mt-2 pt-6 pb-2 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-4"
        >
          <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
            <span className="text-sm font-bold text-brand">UniTrade</span>
            <span className="text-xs text-ink-secondary">
              Verified <span className="font-semibold text-ink">@heritageit.edu.in</span> campus exchange • Zero fees • In-person campus meetups
            </span>
          </div>
          <p className="font-script text-xl text-brand -rotate-2 select-none">
            A greener campus, one exchange at a time ♡
          </p>
        </footer>
      </div>
    </div>
  );
}
