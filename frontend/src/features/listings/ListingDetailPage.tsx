import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Flag,
  Heart,
  MapPin,
  Maximize2,
  MessageCircle,
  RotateCcw,
  Share2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { ReportModal } from '../../components/ReportModal';
import {
  deleteListing,
  getListingDetail,
  getOrCreateConversation,
  getSavedListingIds,
  toggleSaveListing,
  updateListingStatus,
} from '../../lib/marketplaceApi';
import {
  conditionLabel,
  formatInr,
  formatRelativeTime,
  getInitials,
} from '../../lib/format';
import type { ReportTargetType } from '../../types/domain';

export function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [photoIdx, setPhotoIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    type: ReportTargetType;
    id: string;
    label: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: listing, isLoading } = useQuery({
    queryKey: ['listing', id],
    queryFn: () => getListingDetail(id!),
    enabled: Boolean(id),
  });

  const { data: savedIds = [] } = useQuery({
    queryKey: ['saved-ids', profile?.id],
    queryFn: () => getSavedListingIds(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const saveMutation = useMutation({
    mutationFn: (isSaved: boolean) => toggleSaveListing(profile!.id, id!, isSaved),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['saved-ids', profile?.id] });
      void queryClient.invalidateQueries({ queryKey: ['saved-listings', profile?.id] });
    },
  });

  const chatMutation = useMutation({
    mutationFn: () => getOrCreateConversation(id!),
    onSuccess: (convo) => {
      void queryClient.invalidateQueries({ queryKey: ['conversations', profile?.id] });
      navigate(`/inbox/${convo.id}`);
    },
    onError: (err) => setActionError((err as Error).message),
  });

  const statusMutation = useMutation({
    mutationFn: (nextStatus: 'available' | 'sold') => updateListingStatus(id!, nextStatus),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['listing', id] });
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
    },
    onError: (err) => setActionError((err as Error).message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteListing(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      navigate('/activity');
    },
    onError: (err) => setActionError((err as Error).message),
  });

  if (isLoading) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="h-96 rounded-panel bg-surface border border-border-subtle animate-pulse" />
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center flex flex-col items-center gap-4">
        <h1 className="text-2xl font-bold text-navy">Listing not available</h1>
        <p className="text-sm text-ink-secondary">
          This listing may have been removed or deleted by the seller.
        </p>
        <Link
          to="/browse"
          className="px-5 py-2.5 rounded-control bg-accent text-navy text-sm font-semibold"
        >
          Back to browse
        </Link>
      </div>
    );
  }

  const isOwner = Boolean(profile && profile.id === listing.seller_id);
  const isSaved = savedIds.includes(listing.id);
  const loginRedirectUrl = `/login?redirect=${encodeURIComponent(`/listings/${listing.id}`)}`;

  const requireLoginOr = (fn: () => void) => {
    if (!profile) {
      navigate(loginRedirectUrl);
      return;
    }
    fn();
  };

  const handleShare = () => {
    void navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const photos =
    listing.images && listing.images.length > 0
      ? listing.images.map((im) => im.url || im.storage_path)
      : listing.cover_storage_path
      ? [listing.cover_storage_path]
      : [];
  const activePhoto = photos[photoIdx] || null;
  const isSold = listing.status === 'sold';
  const sellerFirstName = listing.seller_name.split(' ')[0] || 'Seller';
  const postedRel = formatRelativeTime(listing.created_at);
  const meetupSpot = listing.meetup_spot || listing.seller_department || 'Campus meetup';

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-5">
      {/* Top Back Navigation */}
      <div>
        <Link
          to="/browse"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-navy transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to browse</span>
        </Link>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Primary Image + About This Item */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          <div className="relative rounded-panel bg-surface border border-border-subtle overflow-hidden aspect-[4/3] flex items-center justify-center shadow-card">
            {activePhoto ? (
              <img
                src={activePhoto}
                alt={`${listing.title} photo ${photoIdx + 1}`}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-sm text-ink-muted font-medium">No photo available</span>
            )}

            {activePhoto && (
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                aria-label="Zoom image"
                className="absolute bottom-3 right-3 px-2.5 py-1.5 rounded-control bg-surface/90 border border-border-subtle text-xs font-semibold text-navy flex items-center gap-1 shadow-sm hover:bg-surface"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Zoom</span>
              </button>
            )}
          </div>

          {photos.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {photos.slice(0, 6).map((url, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPhotoIdx(idx)}
                  aria-label={`View photo ${idx + 1}`}
                  className={`w-16 h-16 shrink-0 rounded-control overflow-hidden border-2 transition-all ${
                    idx === photoIdx
                      ? 'border-navy shadow-sm'
                      : 'border-border-subtle opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={url} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {/* About This Item Card */}
          <div className="rounded-card bg-surface border border-border-subtle shadow-card p-5 sm:p-6">
            <h2 className="text-[16px] font-bold text-navy mb-2.5">About this item</h2>
            <p className="text-[14px] text-ink-body whitespace-pre-wrap leading-relaxed">
              {listing.description || 'No additional description provided.'}
            </p>
          </div>
        </div>

        {/* Right Column: Summary Card + Seller & Action Card + Safety Card */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Card 1: Title, Price, Condition, Meetup */}
          <div className="rounded-card bg-surface border border-border-subtle shadow-card p-5 sm:p-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wider uppercase text-ink-muted">
              <span className="truncate">
                <Link to={`/category/${listing.category_slug}`} className="hover:text-navy">
                  {listing.category_name}
                </Link>{' '}
                / POSTED {postedRel ? postedRel.toUpperCase() : 'TODAY'}
              </span>
              {isSold && (
                <span className="px-2 py-0.5 rounded-full bg-status-sold-bg text-status-sold-text font-bold">
                  Sold
                </span>
              )}
            </div>

            <h1 className="text-[26px] sm:text-[28px] font-bold text-navy leading-tight mt-2">
              {listing.title}
            </h1>

            <div className="flex items-center justify-between gap-3 mt-4">
              <span className="text-[28px] font-bold text-navy tabular-nums">
                {formatInr(listing.price_inr)}
              </span>
              <span className="px-3 py-1 rounded-full bg-sage text-sage-text text-[12px] font-semibold shrink-0">
                {conditionLabel(listing.condition)} condition
              </span>
            </div>

            <p className="inline-flex items-center gap-1.5 text-[13px] text-ink-secondary mt-3">
              <MapPin className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
              <span>Preferred meetup: {meetupSpot}</span>
            </p>
          </div>

          {/* Card 2: Seller & Actions */}
          <div className="rounded-card bg-surface border border-border-subtle shadow-card p-5 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              {listing.seller_avatar_url ? (
                <img
                  src={listing.seller_avatar_url}
                  alt={listing.seller_name}
                  className="w-11 h-11 rounded-full object-cover border border-border-subtle shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-sage text-sage-text flex items-center justify-center text-sm font-bold shrink-0">
                  {getInitials(listing.seller_name)}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-navy truncate">{listing.seller_name}</p>
                <p className="text-[12px] text-ink-secondary truncate">
                  {listing.seller_department ? `${listing.seller_department} · ` : ''}
                  {listing.seller_academic_year}
                </p>
              </div>
            </div>

            {actionError && (
              <p className="text-xs text-status-sold-text font-medium">{actionError}</p>
            )}

            {isOwner ? (
              <div className="flex flex-col gap-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    to={`/listings/${listing.id}/edit`}
                    className="inline-flex items-center justify-center gap-1.5 h-10 rounded-control bg-surface border border-border-subtle text-sm font-semibold text-navy hover:bg-surface-soft"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                    <span>Edit</span>
                  </Link>
                  <button
                    type="button"
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate(listing.status === 'available' ? 'sold' : 'available')
                    }
                    className="inline-flex items-center justify-center gap-1.5 h-10 rounded-control bg-accent hover:bg-accent-hover text-navy text-sm font-semibold"
                  >
                    {listing.status === 'available' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Mark as Sold</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-4 h-4" aria-hidden="true" />
                        <span>Relist</span>
                      </>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    if (window.confirm('Delete this listing? Existing chats will remain readable.')) {
                      deleteMutation.mutate();
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-10 rounded-control bg-status-sold-bg text-status-sold-text text-sm font-semibold"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>Delete listing</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isSold || chatMutation.isPending}
                    onClick={() => requireLoginOr(() => chatMutation.mutate())}
                    className="flex-1 h-11 inline-flex items-center justify-center gap-2 px-4 rounded-control bg-accent hover:bg-accent-hover text-navy text-[14px] font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {isSold
                        ? 'This item has been sold'
                        : !profile
                        ? 'Log in to Buy & Chat Seller'
                        : chatMutation.isPending
                        ? 'Opening chat...'
                        : `Message ${sellerFirstName}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => requireLoginOr(() => saveMutation.mutate(isSaved))}
                    aria-label={isSaved ? 'Unsave listing' : 'Save listing'}
                    className={`w-11 h-11 rounded-control border flex items-center justify-center transition-colors shrink-0 ${
                      isSaved
                        ? 'bg-sage border-sage-border text-navy'
                        : 'bg-surface border-border-subtle text-navy hover:bg-surface-soft'
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 ${isSaved ? 'fill-[#E11D48] text-[#E11D48]' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {!profile && !isSold && (
                  <p className="text-[11px] text-ink-secondary">
                    Verified <span className="font-semibold text-navy">@heritageit.edu.in</span> login required to message sellers.
                  </p>
                )}

                <div className="flex items-center justify-between text-xs text-ink-secondary pt-2 border-t border-border-subtle">
                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex items-center gap-1 hover:text-navy"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{copied ? 'Link copied!' : 'Share'}</span>
                  </button>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        requireLoginOr(() =>
                          setReportTarget({ type: 'listing', id: listing.id, label: listing.title })
                        )
                      }
                      className="inline-flex items-center gap-1 hover:text-status-sold-text"
                    >
                      <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Report listing</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        requireLoginOr(() =>
                          setReportTarget({
                            type: 'user',
                            id: listing.seller_id,
                            label: listing.seller_name,
                          })
                        )
                      }
                      className="inline-flex items-center gap-1 hover:text-status-sold-text"
                    >
                      <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Report seller</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Card 3: Safety Banner */}
          <div className="rounded-card bg-sage/85 border border-sage-border p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-sage-text shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-[13px] font-bold text-navy">Chat first. Pay in person.</p>
              <p className="text-[12px] text-sage-text mt-0.5 leading-relaxed">
                Agree on a public campus spot and check the item before paying.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Image Zoom Lightbox */}
      {zoomOpen && activePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-navy/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            aria-label="Close zoom"
            onClick={() => setZoomOpen(false)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-surface text-navy flex items-center justify-center shadow-lg"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={activePhoto}
            alt={listing.title}
            className="max-w-full max-h-[90vh] object-contain rounded-card"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {reportTarget && (
        <ReportModal
          open={Boolean(reportTarget)}
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          targetLabel={reportTarget.label}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
}
