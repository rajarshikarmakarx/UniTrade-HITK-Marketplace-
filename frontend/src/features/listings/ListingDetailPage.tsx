import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Edit3,
  Flag,
  GraduationCap,
  Maximize2,
  MessageSquare,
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
      void queryClient.invalidateQueries({ queryKey: ['landing-preview-listings'] });
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
    },
    onError: (err) => setActionError((err as Error).message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteListing(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['landing-preview-listings'] });
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      navigate('/activity');
    },
    onError: (err) => setActionError((err as Error).message),
  });

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="h-96 rounded-panel bg-surface border border-border-subtle animate-pulse" />
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center flex flex-col items-center gap-4">
        <h1 className="text-2xl font-bold text-ink">Listing not available</h1>
        <p className="text-sm text-ink-secondary">
          This listing may have been removed or deleted by the seller.
        </p>
        <Link
          to="/browse"
          className="px-5 py-2.5 rounded-control bg-brand text-white text-sm font-bold"
        >
          Back to Listings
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

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="rounded-panel bg-surface border border-border-subtle shadow-card p-5 sm:p-8 flex flex-col gap-6">
        {/* Top Bar: Back to Listings + Bookmark & Share */}
        <div className="flex items-center justify-between border-b border-border-subtle pb-4">
          <Link
            to="/browse"
            className="inline-flex items-center gap-2 text-sm font-semibold text-ink-body hover:text-brand transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Listings</span>
          </Link>

          <div className="flex items-center gap-2">
            {!isOwner && (
              <button
                type="button"
                onClick={() => requireLoginOr(() => saveMutation.mutate(isSaved))}
                aria-label={isSaved ? 'Unsave listing' : 'Save listing'}
                className={`w-9 h-9 rounded-control border flex items-center justify-center transition-colors ${
                  isSaved
                    ? 'bg-brand-tint border-brand/30 text-brand'
                    : 'bg-surface border-border-subtle text-ink-secondary hover:text-brand'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={handleShare}
              aria-label="Share listing"
              className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-control border border-border-subtle bg-surface text-ink-secondary hover:text-brand text-xs font-semibold"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              {copied && <span>Copied!</span>}
            </button>
          </div>
        </div>

        {/* 2-Column Split (55% Media / 45% Product Info) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Vertical Thumbnail Strip + Primary Image */}
          <div className="lg:col-span-7 flex flex-col-reverse sm:flex-row gap-3">
            {photos.length > 1 && (
              <div className="flex sm:flex-col gap-2.5 overflow-x-auto sm:overflow-visible shrink-0">
                {photos.slice(0, 6).map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPhotoIdx(idx)}
                    aria-label={`View photo ${idx + 1}`}
                    className={`w-16 h-16 shrink-0 rounded-[10px] overflow-hidden border-2 transition-all ${
                      idx === photoIdx ? 'border-brand shadow-sm' : 'border-border-subtle opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <div className="relative flex-1 aspect-[4/3] rounded-card bg-surface-soft border border-border-subtle overflow-hidden flex items-center justify-center">
              {activePhoto ? (
                <img
                  src={activePhoto}
                  alt={`${listing.title} photo ${photoIdx + 1}`}
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-sm text-ink-muted font-medium">No photo available</span>
              )}

              {activePhoto && (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label="Zoom image"
                  className="absolute bottom-3 right-3 px-2.5 py-1.5 rounded-control bg-surface/90 border border-border-subtle text-xs font-semibold text-ink flex items-center gap-1 shadow-sm hover:text-brand"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Zoom</span>
                </button>
              )}
            </div>
          </div>

          {/* Right: Product Info */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2">
              <Link
                to={`/category/${listing.category_slug}`}
                className="px-3 py-1 rounded-full bg-surface-muted text-ink-body text-xs font-semibold hover:text-brand"
              >
                {listing.category_name}
              </Link>
              <span className="text-xs font-medium text-ink-secondary">
                Posted {formatRelativeTime(listing.created_at)}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <h1 className="text-2xl font-bold text-ink">{listing.title}</h1>
              <div className="flex items-center gap-3">
                <span className="text-[28px] font-extrabold text-brand tabular-nums">
                  {formatInr(listing.price_inr)}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    isSold
                      ? 'bg-status-sold-bg text-status-sold-text'
                      : 'bg-status-available-bg text-status-available-text'
                  }`}
                >
                  {isSold ? 'Sold' : 'Available'}
                </span>
              </div>
            </div>

            {/* Metadata Rows (Privacy-safe: never show email/phone) */}
            <div className="flex flex-col gap-2 py-3 border-y border-border-subtle text-sm text-ink-body">
              <div className="flex items-center gap-2.5">
                <GraduationCap className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-ink">{listing.seller_name}</strong> •{' '}
                  {listing.seller_academic_year}
                  {listing.seller_department ? ` • ${listing.seller_department}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-status-available-text shrink-0" aria-hidden="true" />
                <span>{conditionLabel(listing.condition)} Condition</span>
              </div>
            </div>

            <p className="text-sm text-ink-body whitespace-pre-wrap leading-relaxed">
              {listing.description || 'No additional description provided.'}
            </p>

            {actionError && (
              <p className="text-sm text-status-sold-text font-medium">{actionError}</p>
            )}

            {/* Primary Actions */}
            {isOwner ? (
              <div className="flex flex-col gap-2.5 pt-2">
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    to={`/listings/${listing.id}/edit`}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-control bg-surface border border-border-subtle text-sm font-bold text-ink hover:bg-surface-muted"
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
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-control bg-brand text-white text-sm font-bold hover:bg-brand-hover"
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
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-control bg-status-sold-bg text-status-sold-text text-sm font-bold"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>Delete listing</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 pt-1">
                <button
                  type="button"
                  disabled={isSold || chatMutation.isPending}
                  onClick={() => requireLoginOr(() => chatMutation.mutate())}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-control bg-brand text-white text-sm font-bold hover:bg-brand-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isSold
                      ? 'This item has been sold'
                      : !profile
                      ? 'Log in to Buy & Chat Seller'
                      : chatMutation.isPending
                      ? 'Opening chat...'
                      : 'Message Seller'}
                  </span>
                </button>

                {!profile && !isSold && (
                  <p className="text-xs text-ink-secondary text-center">
                    Verified <span className="font-semibold text-brand">@heritageit.edu.in</span> login required to message sellers.
                  </p>
                )}

                <div className="flex items-center justify-between text-xs text-ink-secondary pt-2 border-t border-border-subtle">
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
            )}
          </div>
        </div>
      </div>

      {/* Image Zoom Lightbox */}
      {zoomOpen && activePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            aria-label="Close zoom"
            onClick={() => setZoomOpen(false)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-surface text-ink flex items-center justify-center shadow-lg"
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
