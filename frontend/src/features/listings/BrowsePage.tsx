import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Armchair,
  Bike,
  BookOpen,
  Cpu,
  FlaskConical,
  LayoutGrid,
  MapPin,
  Package,
  PencilRuler,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { ListingCard } from '../../components/ListingCard';
import {
  getCategories,
  getSavedListingIds,
  searchListings,
  toggleSaveListing,
} from '../../lib/marketplaceApi';
import { CONDITIONS, type ListingCondition } from '../../types/domain';

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'hostel-essentials': ShoppingBag,
  'engineering-drawing-kits': PencilRuler,
  'lab-essentials': FlaskConical,
  'books-academic-materials': BookOpen,
  electronics: Cpu,
  furniture: Armchair,
  cycles: Bike,
  miscellaneous: Package,
};

const SHORT_CATEGORY_LABELS: Record<string, string> = {
  'engineering-drawing-kits': 'Engineering kits',
  electronics: 'Electronics',
  'books-academic-materials': 'Books',
  'hostel-essentials': 'Campus essentials',
  'lab-essentials': 'Lab essentials',
  furniture: 'Furniture',
  cycles: 'Cycles',
  miscellaneous: 'Misc',
};

export function BrowsePage() {
  const { profile } = useAuth();
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [queryInput, setQueryInput] = useState(searchParams.get('q') || '');
  const [debouncedQuery, setDebouncedQuery] = useState(searchParams.get('q') || '');
  const [condition, setCondition] = useState<ListingCondition | ''>(
    (searchParams.get('condition') as ListingCondition | '') || ''
  );
  const [minPrice, setMinPrice] = useState(searchParams.get('min') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('max') || '');
  const [sort, setSort] = useState<'newest' | 'price_asc' | 'price_desc' | 'relevance'>(
    (searchParams.get('sort') as 'newest' | 'price_asc' | 'price_desc' | 'relevance') || 'newest'
  );
  const [page, setPage] = useState(Number(searchParams.get('page') || 1));
  const [filtersOpen, setFiltersOpen] = useState(false);

  const activeSlug = slug || searchParams.get('category') || '';

  useEffect(() => {
    setQueryInput(searchParams.get('q') || '');
    setDebouncedQuery(searchParams.get('q') || '');
  }, [searchParams]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(queryInput);
      setPage(1);
    }, 200);
    return () => clearTimeout(t);
  }, [queryInput]);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: getCategories,
  });

  const { data: savedIds = [] } = useQuery({
    queryKey: ['saved-ids', profile?.id],
    queryFn: () => getSavedListingIds(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const { data, isLoading, isError, error } = useQuery({
    queryKey: [
      'listings',
      debouncedQuery,
      activeSlug,
      condition,
      minPrice,
      maxPrice,
      sort,
      page,
    ],
    queryFn: () =>
      searchListings({
        query: debouncedQuery || undefined,
        categorySlug: activeSlug || undefined,
        condition: condition || undefined,
        minPrice: minPrice ? Number(minPrice) : undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        sort,
        page,
        pageSize: 24,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: ({ id, isSaved }: { id: string; isSaved: boolean }) =>
      toggleSaveListing(profile!.id, id, isSaved),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['saved-ids', profile?.id] });
      void queryClient.invalidateQueries({ queryKey: ['saved-listings', profile?.id] });
    },
  });

  const items = data?.items || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / 24));
  const savedSet = new Set(savedIds);

  const selectCategory = (nextSlug: string) => {
    setPage(1);
    if (!nextSlug) {
      navigate('/browse');
    } else {
      navigate(`/category/${nextSlug}`);
    }
  };

  const clearFilters = () => {
    setQueryInput('');
    setDebouncedQuery('');
    setCondition('');
    setMinPrice('');
    setMaxPrice('');
    setSort('newest');
    setPage(1);
    setSearchParams({});
    if (slug) navigate('/browse');
  };

  const handleToggleSave = (listingId: string, isSaved: boolean) => {
    if (!profile) {
      const redirect = encodeURIComponent(location.pathname + location.search);
      navigate(`/login?redirect=${redirect}`);
      return;
    }
    saveMutation.mutate({ id: listingId, isSaved });
  };

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedQuery(queryInput);
    setPage(1);
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-7 flex flex-col gap-5 sm:gap-6">
      {/* Dark Navy Hero Banner */}
      <section className="relative rounded-[20px] sm:rounded-hero bg-navy overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-card">
        {/* Mobile-only decorative geometric accent in top-right (matches UniTrade · Browse-mobile.png) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 130 110"
          fill="none"
          className="lg:hidden pointer-events-none select-none absolute top-0 right-0 w-28 h-24 sm:w-36 sm:h-28"
        >
          <circle cx="88" cy="22" r="24" fill="#9FBF58" fillOpacity="0.88" />
          <circle cx="118" cy="48" r="9" fill="#E39A79" fillOpacity="0.82" />
          <polygon
            points="44,58 118,22 104,70"
            fill="#DEF38E"
            fillOpacity="0.16"
            stroke="#DEF38E"
            strokeOpacity="0.7"
            strokeWidth="1.6"
          />
          <circle
            cx="87"
            cy="47"
            r="14"
            fill="#202235"
            fillOpacity="0.75"
            stroke="#2B2E45"
            strokeWidth="2.5"
          />
        </svg>

        <div className="relative z-10 lg:col-span-6 p-5 sm:p-8 lg:py-11 lg:px-11 flex flex-col justify-center gap-3.5 sm:gap-4">
          <span className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-navy-hover text-[10px] sm:text-[11px] font-bold tracking-[0.06em] uppercase text-[#D6D8E4]">
            <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#9FB368]" aria-hidden="true" />
            <span>Campus Marketplace</span>
          </span>

          <h1 className="text-[28px] sm:text-[38px] lg:text-[46px] font-bold text-white leading-[1.08] tracking-[-0.025em] max-w-[260px] sm:max-w-none">
            Good finds.
            <br />
            Better campus deals.
          </h1>

          <p className="text-[13px] sm:text-[15px] text-[#B8BAC8] leading-snug sm:leading-relaxed max-w-[340px] sm:max-w-none">
            Buy and sell with students at your college. Chat here, then meet on campus to trade.
          </p>

          <form
            onSubmit={handleHeroSearch}
            className="mt-1 sm:mt-2 bg-surface rounded-[12px] p-1.5 flex items-center gap-1.5 sm:gap-2 max-w-[440px] shadow-sm"
          >
            <Search className="w-4 h-4 text-ink-muted ml-2 sm:ml-2.5 shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search for kits, calculators, books..."
              aria-label="Search listings"
              className="flex-1 min-w-0 h-9 bg-transparent text-[13px] text-navy placeholder:text-ink-muted focus:outline-none"
            />
            <button
              type="submit"
              className="px-3.5 sm:px-4 h-9 rounded-[8px] bg-accent hover:bg-accent-hover text-navy text-[12px] sm:text-[13px] font-semibold shrink-0 transition-colors"
            >
              Search
            </button>
          </form>
        </div>

        {/* Desktop-only right product flat-lay artwork */}
        <div className="hidden lg:flex lg:col-span-6 relative bg-navy-deep min-h-[300px] items-center justify-end overflow-hidden">
          <img
            src="/hero-campus-kit.webp"
            alt="Campus drafting kit, grid notebook, scientific calculator, and set square"
            width={680}
            height={424}
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-navy to-transparent"
          />
        </div>
      </section>

      {/* Category Filter Pills */}
      <div
        role="group"
        aria-label="Category filters"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-4 px-4 sm:mx-0 sm:px-0"
      >
        <button
          type="button"
          onClick={() => selectCategory('')}
          className={`shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 rounded-full text-[12px] sm:text-[13px] font-medium transition-colors ${
            !activeSlug
              ? 'bg-navy text-white'
              : 'bg-surface border border-border-subtle text-navy hover:bg-surface-soft'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
          <span>All items</span>
        </button>

        {categories.map((cat) => {
          const IconComp = CATEGORY_ICONS[cat.slug] || Package;
          const label = SHORT_CATEGORY_LABELS[cat.slug] || cat.name;
          const isActive = activeSlug === cat.slug;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => selectCategory(cat.slug)}
              className={`shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 rounded-full text-[12px] sm:text-[13px] font-medium transition-colors ${
                isActive
                  ? 'bg-navy text-white'
                  : 'bg-surface border border-border-subtle text-navy hover:bg-surface-soft'
              }`}
            >
              <IconComp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Section Title & Sort / Filter Row (side-by-side on mobile too) */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] sm:text-[26px] font-bold text-navy tracking-tight leading-tight">
            {activeSlug
              ? categories.find((c) => c.slug === activeSlug)?.name || 'Category'
              : 'Fresh on campus'}
          </h2>
          <p className="text-[12px] sm:text-[13px] text-ink-secondary mt-0.5 leading-snug">
            {total} {total === 1 ? 'recent listing' : 'recent listings'} from fellow students
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <select
            aria-label="Sort listings"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as 'newest' | 'price_asc' | 'price_desc' | 'relevance');
              setPage(1);
            }}
            className="h-9 px-2.5 sm:px-3 rounded-control bg-surface border border-border-subtle text-[12px] sm:text-[13px] font-medium text-navy focus:border-navy focus:outline-none cursor-pointer"
          >
            <option value="newest">Newest first</option>
            {debouncedQuery && <option value="relevance">Relevance</option>}
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            aria-label="Toggle filters"
            className={`h-9 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-control border text-[12px] sm:text-[13px] font-medium transition-colors ${
              filtersOpen || condition || minPrice || maxPrice
                ? 'bg-sage border-sage-border text-sage-text'
                : 'bg-surface border-border-subtle text-navy hover:bg-surface-soft'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Filters</span>
          </button>
        </div>
      </div>

      {/* Collapsible Condition & Price Filters */}
      {filtersOpen && (
        <div className="p-4 rounded-card bg-surface border border-border-subtle shadow-card grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-condition" className="text-xs font-semibold text-ink-secondary">
              Condition
            </label>
            <select
              id="filter-condition"
              value={condition}
              onChange={(e) => {
                setCondition(e.target.value as ListingCondition | '');
                setPage(1);
              }}
              className="px-3 py-2 rounded-control bg-surface-soft border border-border-subtle text-sm text-navy"
            >
              <option value="">Any condition</option>
              {CONDITIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-min" className="text-xs font-semibold text-ink-secondary">
              Min Price (₹)
            </label>
            <input
              id="filter-min"
              type="number"
              min={0}
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value);
                setPage(1);
              }}
              placeholder="0"
              className="px-3 py-2 rounded-control bg-surface-soft border border-border-subtle text-sm text-navy tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-max" className="text-xs font-semibold text-ink-secondary">
              Max Price (₹)
            </label>
            <input
              id="filter-max"
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setPage(1);
              }}
              placeholder="5000+"
              className="px-3 py-2 rounded-control bg-surface-soft border border-border-subtle text-sm text-navy tabular-nums"
            />
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className="py-2 px-3 rounded-control bg-surface-muted border border-border-subtle text-sm font-semibold text-navy hover:bg-sage"
          >
            Reset all
          </button>
        </div>
      )}

      {/* Results Area (2 columns on mobile, 4 columns on desktop) */}
      {isError ? (
        <div
          role="alert"
          className="p-6 rounded-panel bg-status-sold-bg border border-status-sold-text/20 text-sm text-status-sold-text font-medium"
        >
          Failed to load listings: {(error as Error)?.message || 'Server error'}
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-52 sm:h-64 rounded-[14px] sm:rounded-card bg-surface border border-border-subtle animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="p-10 sm:p-12 rounded-panel bg-surface border border-border-subtle shadow-card text-center flex flex-col items-center gap-4">
          <h3 className="text-xl font-bold text-navy">No items found</h3>
          <p className="text-sm text-ink-secondary max-w-md">
            Try clearing your search or category filters, or be the first student to list one.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={clearFilters}
              className="px-4 py-2.5 rounded-control bg-surface border border-border-subtle text-sm font-semibold text-navy hover:bg-surface-soft"
            >
              Clear filters
            </button>
            <Link
              to={profile ? '/sell' : '/login?redirect=/sell'}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-control bg-accent hover:bg-accent-hover text-navy text-sm font-semibold"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>List an item</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {items.map((item) => (
            <ListingCard
              key={item.id}
              listing={item}
              isSaved={savedSet.has(item.id)}
              onToggleSave={handleToggleSave}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-4 py-2 rounded-control bg-surface border border-border-subtle text-sm font-semibold text-navy disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs font-semibold text-ink-secondary tabular-nums">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-4 py-2 rounded-control bg-surface border border-border-subtle text-sm font-semibold text-navy disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {/* Safety Callout Strip */}
      <div className="rounded-[12px] bg-sage/75 border border-sage-border px-4 py-3 flex items-center gap-2.5 text-[12px] sm:text-[13px] text-sage-text">
        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Meet in a public spot on campus and check the item before you pay.</span>
      </div>
    </div>
  );
}
