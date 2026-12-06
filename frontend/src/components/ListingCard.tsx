import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import {
  conditionLabel,
  conditionToneClass,
  formatInr,
  formatRelativeTime,
} from '../lib/format';
import type { Listing } from '../types/domain';

interface ListingCardProps {
  listing: Listing;
  isSaved: boolean;
  onToggleSave: (listingId: string, currentlySaved: boolean) => void;
}

export function ListingCard({ listing, isSaved, onToggleSave }: ListingCardProps) {
  const thumb = listing.cover_thumb_path || listing.cover_storage_path;

  return (
    <article className="group h-full flex flex-col justify-between rounded-lg bg-dark-surface-container-low border border-dark-outline-variant hover:border-accent transition-colors duration-state-change overflow-hidden">
      <Link to={`/listings/${listing.id}`} className="flex flex-col flex-1">
        {/* Image Cover */}
        <div className="relative aspect-[16/10] w-full bg-dark-surface-container overflow-hidden border-b border-dark-outline-variant">
          {thumb ? (
            <img
              src={thumb}
              alt={listing.title}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-surface-enter"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center font-mono text-xs text-dark-on-surface-variant">
              [U] NO PHOTO
            </div>
          )}
          {listing.status === 'sold' && (
            <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded bg-dark-surface/90 border border-warning text-warning font-mono text-xs font-semibold">
              SOLD
            </span>
          )}
        </div>

        {/* Body */}
        <div className="p-gutter-md flex flex-col gap-2 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="px-2 py-0.5 rounded bg-dark-surface-container-high text-dark-primary font-mono text-xs truncate">
              {listing.category_name}
            </span>
            <span className={`font-mono text-xs shrink-0 ${conditionToneClass(listing.condition)}`}>
              {conditionLabel(listing.condition)}
            </span>
          </div>

          <h2 className="font-title text-base font-semibold text-dark-on-surface line-clamp-2">
            {listing.title}
          </h2>

          <p className="font-mono text-xs text-dark-on-surface-variant mt-auto pt-1 truncate">
            {listing.seller_academic_year} • {formatRelativeTime(listing.created_at)}
          </p>
        </div>
      </Link>

      {/* Footer */}
      <div className="px-gutter-md py-3 border-t border-dark-outline-variant flex items-center justify-between gap-2">
        <span className="font-headline text-xl font-semibold text-dark-on-surface tabular-nums">
          {formatInr(listing.price_inr)}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleSave(listing.id, isSaved)}
            aria-label={isSaved ? 'Remove from saved listings' : 'Save listing'}
            className={`inline-flex items-center justify-center w-10 h-10 rounded border transition-colors duration-state-change ${
              isSaved
                ? 'bg-dark-primary-container/20 border-accent text-dark-primary'
                : 'bg-dark-surface-container border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
            }`}
          >
            <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
          <Link
            to={`/listings/${listing.id}`}
            className="inline-flex items-center justify-center px-3 min-h-[40px] rounded bg-dark-primary-container text-dark-on-primary-container text-sm font-medium hover:opacity-90"
          >
            View
          </Link>
        </div>
      </div>
    </article>
  );
}
