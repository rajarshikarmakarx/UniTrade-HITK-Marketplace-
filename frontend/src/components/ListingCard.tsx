import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { formatInr } from '../lib/format';
import type { Listing } from '../types/domain';

interface ListingCardProps {
  listing: Listing;
  isSaved: boolean;
  onToggleSave: (listingId: string, currentlySaved: boolean) => void;
}

export function ListingCard({ listing, isSaved, onToggleSave }: ListingCardProps) {
  const thumb = listing.cover_thumb_path || listing.cover_storage_path;
  const isSold = listing.status === 'sold';

  return (
    <article className="group h-full flex flex-col rounded-card bg-surface border border-border-subtle shadow-card hover:shadow-card-hover transition-all duration-150 p-3">
      {/* 4:3 Image Container with floating heart (top-right) & status pill (bottom-left) */}
      <div className="relative aspect-[4/3] w-full rounded-[12px] bg-surface-muted overflow-hidden border border-border-subtle/70">
        <Link to={`/listings/${listing.id}`} className="block w-full h-full">
          {thumb ? (
            <img
              src={thumb}
              alt={listing.title}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-ink-muted">
              No Photo
            </div>
          )}
        </Link>

        {/* Floating Wishlist Heart (top-right) */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            onToggleSave(listing.id, isSaved);
          }}
          aria-label={isSaved ? 'Remove from saved listings' : 'Save listing'}
          className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-surface/95 shadow-sm border border-border-subtle flex items-center justify-center text-brand transition-transform hover:scale-105"
        >
          <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
        </button>

        {/* Floating Status Pill (bottom-left) */}
        <span
          className={`absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
            isSold
              ? 'bg-status-sold-bg text-status-sold-text'
              : 'bg-status-available-bg text-status-available-text'
          }`}
        >
          {isSold ? 'Sold' : 'Available'}
        </span>
      </div>

      {/* Card Footer */}
      <Link to={`/listings/${listing.id}`} className="pt-3 px-1 pb-1 flex flex-col gap-0.5 flex-1">
        <h2 className="text-[15px] font-bold text-ink line-clamp-1 group-hover:text-brand transition-colors">
          {listing.title}
        </h2>
        <span className="text-[18px] font-extrabold text-brand tabular-nums">
          {formatInr(listing.price_inr)}
        </span>
        <p className="text-xs font-medium text-ink-secondary truncate mt-auto pt-0.5">
          {listing.seller_academic_year}
          {listing.seller_department ? ` • ${listing.seller_department}` : ''}
        </p>
      </Link>
    </article>
  );
}
