import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { ListingCard } from '../../components/ListingCard';
import {
  getCategories,
  getSavedListingIds,
  searchListings,
  toggleSaveListing,
} from '../../lib/marketplaceApi';
import { CONDITIONS, type ListingCondition } from '../../types/domain';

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
  const [sort, setSort] = useState<'newest' | 'price_asc' | 'price_desc'>(
    (searchParams.get('sort') as 'newest' | 'price_asc' | 'price_desc') || 'newest'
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
    }, 220);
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
      {/* Page Header & Search Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="inline-flex self-start px-2.5 py-0.5 rounded-full bg-brand-tint text-brand text-xs font-bold">
            {total} {total === 1 ? 'item' : 'items'} available
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
            {activeSlug
              ? categories.find((c) => c.slug === activeSlug)?.name || 'Category'
              : 'Browse campus gear'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <div className="relative w-full sm:flex-1 sm:min-w-[220px] md:w-64">
            <Search
              className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search drafter, kettle, cycle..."
              aria-label="Search listings"
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-full bg-surface border border-border-subtle text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <select
            aria-label="Sort listings"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as 'newest' | 'price_asc' | 'price_desc');
              setPage(1);
            }}
            className="flex-1 sm:flex-initial min-h-[44px] px-3.5 py-2 rounded-control bg-surface border border-border-subtle text-sm font-semibold text-ink focus:border-brand focus:outline-none"
          >
            <option value="newest">Sort by: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-control border text-sm font-semibold transition-colors ${
              filtersOpen || condition || minPrice || maxPrice
                ? 'bg-brand-tint border-brand/30 text-brand'
                : 'bg-surface border-border-subtle text-ink hover:bg-surface-muted'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>Filters</span>
          </button>
        </div>
      </div>

      {/* Collapsible Condition & Price Filters */}
      {filtersOpen && (
        <div className="p-4 rounded-panel bg-surface border border-border-subtle shadow-card grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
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
              className="px-3 py-2 rounded-control bg-surface-soft border border-border-subtle text-sm text-ink"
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
              className="px-3 py-2 rounded-control bg-surface-soft border border-border-subtle text-sm text-ink tabular-nums"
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
              className="px-3 py-2 rounded-control bg-surface-soft border border-border-subtle text-sm text-ink tabular-nums"
            />
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className="py-2 px-3 rounded-control bg-surface-muted border border-border-subtle text-sm font-semibold text-ink hover:bg-brand-tint/50"
          >
            Reset all
          </button>
        </div>
      )}

      {/* Category Pills */}
      <div
        role="group"
        aria-label="Category filters"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        <button
          type="button"
          onClick={() => selectCategory('')}
          className={`shrink-0 px-4 py-2 rounded-full text-xs font-bold transition-colors ${
            !activeSlug
              ? 'bg-brand text-white'
              : 'bg-surface border border-border-subtle text-ink-body hover:bg-surface-muted'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => selectCategory(cat.slug)}
            className={`shrink-0 px-4 py-2 rounded-full text-xs font-bold transition-colors ${
              activeSlug === cat.slug
                ? 'bg-brand text-white'
                : 'bg-surface border border-border-subtle text-ink-body hover:bg-surface-muted'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Results Area */}
      {isError ? (
        <div
          role="alert"
          className="p-6 rounded-panel bg-status-sold-bg border border-status-sold-text/20 text-sm text-status-sold-text font-medium"
        >
          Failed to load listings: {(error as Error)?.message || 'Server error'}
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-64 rounded-card bg-surface border border-border-subtle animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="p-12 rounded-panel bg-surface border border-border-subtle shadow-card text-center flex flex-col items-center gap-4">
          <h2 className="text-xl font-bold text-ink">No items found</h2>
          <p className="text-sm text-ink-secondary max-w-md">
            Try clearing your search or category filters, or be the first student to list one.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={clearFilters}
              className="px-4 py-2.5 rounded-control bg-surface border border-border-subtle text-sm font-bold text-ink hover:bg-surface-muted"
            >
              Clear filters
            </button>
            <Link
              to="/sell"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-control bg-brand text-white text-sm font-bold hover:bg-brand-hover"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create a listing</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-4">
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
        <div className="flex items-center justify-center gap-3 pt-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-4 py-2 rounded-control bg-surface border border-border-subtle text-sm font-semibold text-ink disabled:opacity-40"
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
            className="px-4 py-2 rounded-control bg-surface border border-border-subtle text-sm font-semibold text-ink disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
