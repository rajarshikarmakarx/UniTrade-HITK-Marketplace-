import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, List, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { ListingCard } from '../../components/ListingCard';
import {
  getCategories,
  getSavedListingIds,
  searchListings,
  toggleSaveListing,
} from '../../lib/marketplaceApi';
import { conditionLabel, conditionToneClass, formatInr, formatRelativeTime } from '../../lib/format';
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
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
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

  const { data, isLoading } = useQuery({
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
    <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-8 flex flex-col gap-gutter-lg">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs text-dark-primary uppercase">
            CAMPUS INVENTORY • {total} AVAILABLE
          </span>
          <h1 className="font-headline text-2xl sm:text-4xl font-semibold text-dark-on-surface">
            {activeSlug
              ? categories.find((c) => c.slug === activeSlug)?.name || 'Category'
              : 'Browse campus gear'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px] sm:w-64">
            <Search
              className="w-4 h-4 text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search drafter, kettle, cycle..."
              aria-label="Search listings"
              className="w-full pl-9 pr-3 py-2 min-h-[44px] rounded bg-dark-surface-container-low border border-dark-outline-variant text-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:border-accent focus:outline-none"
            />
          </div>

          <select
            aria-label="Sort listings"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as 'newest' | 'price_asc' | 'price_desc');
              setPage(1);
            }}
            className="min-h-[44px] rounded bg-dark-surface-container-low border border-dark-outline-variant px-3 py-2 text-sm text-dark-on-surface focus:border-accent focus:outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded border text-sm ${
              filtersOpen || condition || minPrice || maxPrice
                ? 'bg-dark-surface-container-high border-accent text-dark-primary'
                : 'bg-dark-surface-container-low border-dark-outline-variant text-dark-on-surface'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>Filters</span>
          </button>

          <div className="hidden sm:inline-flex rounded border border-dark-outline-variant bg-dark-surface-container-low p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`p-2 rounded ${
                viewMode === 'grid'
                  ? 'bg-dark-surface-container-high text-dark-on-surface'
                  : 'text-dark-on-surface-variant'
              }`}
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              className={`p-2 rounded ${
                viewMode === 'table'
                  ? 'bg-dark-surface-container-high text-dark-on-surface'
                  : 'text-dark-on-surface-variant'
              }`}
            >
              <List className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Optional Filters (Condition & Price Range) */}
      {filtersOpen && (
        <div className="p-gutter-md rounded-lg bg-dark-surface-container-low border border-dark-outline-variant grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-condition" className="font-mono text-xs text-dark-on-surface-variant">
              CONDITION
            </label>
            <select
              id="filter-condition"
              value={condition}
              onChange={(e) => {
                setCondition(e.target.value as ListingCondition | '');
                setPage(1);
              }}
              className="min-h-[40px] rounded bg-dark-surface-container border border-dark-outline-variant px-3 text-sm text-dark-on-surface"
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
            <label htmlFor="filter-min" className="font-mono text-xs text-dark-on-surface-variant">
              MIN PRICE (₹)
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
              className="min-h-[40px] rounded bg-dark-surface-container border border-dark-outline-variant px-3 text-sm text-dark-on-surface tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-max" className="font-mono text-xs text-dark-on-surface-variant">
              MAX PRICE (₹)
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
              placeholder="10000"
              className="min-h-[40px] rounded bg-dark-surface-container border border-dark-outline-variant px-3 text-sm text-dark-on-surface tabular-nums"
            />
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className="min-h-[40px] px-3 rounded bg-dark-surface-container-high border border-dark-outline-variant text-sm text-dark-on-surface hover:border-accent"
          >
            Reset all
          </button>
        </div>
      )}

      {/* 8 Category Filter Chips */}
      <div
        role="group"
        aria-label="Category filters"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        <button
          type="button"
          onClick={() => selectCategory('')}
          className={`shrink-0 px-3.5 min-h-[38px] rounded-full text-sm font-medium transition-colors duration-state-change ${
            !activeSlug
              ? 'bg-dark-inverse-surface text-dark-inverse-on-surface'
              : 'bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => selectCategory(cat.slug)}
            className={`shrink-0 px-3.5 min-h-[38px] rounded-full text-sm font-medium transition-colors duration-state-change ${
              activeSlug === cat.slug
                ? 'bg-dark-inverse-surface text-dark-inverse-on-surface'
                : 'bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Results Area */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-72 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="p-12 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant text-center flex flex-col items-center gap-4">
          <h2 className="font-headline text-xl font-semibold text-dark-on-surface">
            No items found
          </h2>
          <p className="text-sm text-dark-on-surface-variant max-w-md">
            Try clearing your search or category filters, or be the first student to list one.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={clearFilters}
              className="px-4 min-h-[44px] rounded bg-dark-surface-container-high border border-dark-outline-variant text-sm font-medium text-dark-on-surface"
            >
              Clear filters
            </button>
            <Link
              to="/sell"
              className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded bg-dark-primary-container text-dark-on-primary-container text-sm font-medium"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create a listing</span>
            </Link>
          </div>
        </div>
      ) : viewMode === 'table' ? (
        <div className="rounded-lg bg-dark-surface-container-lowest border border-dark-outline-variant overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-dark-outline-variant text-dark-on-surface-variant font-mono text-xs">
                <th scope="col" className="py-3 px-4">ITEM & SELLER</th>
                <th scope="col" className="py-3 px-4">CATEGORY</th>
                <th scope="col" className="py-3 px-4">CONDITION</th>
                <th scope="col" className="py-3 px-4">POSTED</th>
                <th scope="col" className="py-3 px-4 text-right">PRICE</th>
                <th scope="col" className="py-3 px-4 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-outline-variant">
              {items.map((item) => (
                <tr
                  key={item.id}
                  className="hover:bg-dark-surface-container-low transition-colors duration-state-change"
                >
                  <td className="py-3 px-4">
                    <Link to={`/listings/${item.id}`} className="flex flex-col">
                      <span className="font-medium text-sm text-dark-on-surface hover:text-dark-primary">
                        {item.title}
                      </span>
                      <span className="text-xs text-dark-on-surface-variant">
                        {item.seller_name} • {item.seller_academic_year}
                      </span>
                    </Link>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded bg-dark-surface-container-high text-dark-primary font-mono text-xs">
                      {item.category_name}
                    </span>
                  </td>
                  <td className={`py-3 px-4 font-mono text-xs ${conditionToneClass(item.condition)}`}>
                    {conditionLabel(item.condition)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-dark-on-surface-variant">
                    {formatRelativeTime(item.created_at)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-sm font-semibold tabular-nums">
                    {formatInr(item.price_inr)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Link
                      to={`/listings/${item.id}`}
                      className="inline-flex items-center px-3 py-1.5 rounded bg-dark-surface-container-high border border-dark-outline-variant text-xs font-mono hover:border-accent"
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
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

      {/* Pagination (24 per page) */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-4 min-h-[40px] rounded bg-dark-surface-container-low border border-dark-outline-variant text-sm disabled:opacity-40"
          >
            Previous
          </button>
          <span className="font-mono text-xs text-dark-on-surface-variant tabular-nums">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-4 min-h-[40px] rounded bg-dark-surface-container-low border border-dark-outline-variant text-sm disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
