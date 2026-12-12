import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CloudUpload,
  Trash2,
} from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '../../app/AuthContext';
import {
  createListing,
  getCategories,
  getListingDetail,
  updateListing,
  uploadListingImage,
} from '../../lib/marketplaceApi';
import { compressListingImage, type ProcessedImage } from '../../lib/imageCompression';
import { CONDITIONS, PROHIBITED_ITEMS, type ListingCondition } from '../../types/domain';

const DRAFT_KEY = 'unitrade_sell_draft_v1';

const listingSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(80, 'Max 80 characters'),
  category_id: z.string().min(1, 'Select a category'),
  condition: z.enum(['new', 'like_new', 'good', 'fair']),
  price_inr: z
    .number()
    .int('Price must be a whole number')
    .gt(0, 'Price must be > ₹0')
    .lte(1_000_000, 'Max ₹10,00,000'),
  description: z.string().max(1000, 'Description max 1,000 characters'),
});

interface PhotoSlot {
  id: string;
  previewUrl: string;
  processed?: ProcessedImage;
  existingStoragePath?: string;
  existingThumbPath?: string | null;
}

export function SellPage() {
  const { id: editId } = useParams<{ id?: string }>();
  const isEdit = Boolean(editId);
  const { profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: getCategories,
  });

  const { data: existingListing } = useQuery({
    queryKey: ['listing', editId],
    queryFn: () => getListingDetail(editId!),
    enabled: isEdit,
  });

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [condition, setCondition] = useState<ListingCondition>('like_new');
  const [priceStr, setPriceStr] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PhotoSlot[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isEdit) return;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as {
          title?: string;
          categoryId?: string;
          condition?: ListingCondition;
          priceStr?: string;
          description?: string;
        };
        if (d.title) setTitle(d.title);
        if (d.categoryId) setCategoryId(d.categoryId);
        if (d.condition) setCondition(d.condition);
        if (d.priceStr) setPriceStr(d.priceStr);
        if (d.description) setDescription(d.description);
      }
    } catch {
      // ignore
    }
  }, [isEdit]);

  useEffect(() => {
    if (!categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    if (isEdit) return;
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ title, categoryId, condition, priceStr, description })
    );
  }, [isEdit, title, categoryId, condition, priceStr, description]);

  useEffect(() => {
    if (isEdit && existingListing) {
      if (existingListing.seller_id !== profile?.id) {
        navigate('/browse');
        return;
      }
      setTitle(existingListing.title);
      setCategoryId(existingListing.category_id);
      setCondition(existingListing.condition);
      setPriceStr(String(existingListing.price_inr));
      setDescription(existingListing.description);
      setPhotos(
        (existingListing.images || []).map((img) => ({
          id: img.id,
          previewUrl: img.url || img.storage_path,
          existingStoragePath: img.storage_path,
          existingThumbPath: img.thumb_path,
        }))
      );
    }
  }, [isEdit, existingListing, profile?.id, navigate]);

  const handleFiles = async (files: File[]) => {
    if (!files.length) return;
    setError(null);
    const remaining = 6 - photos.length;
    if (remaining <= 0) {
      setError('Maximum 6 photos allowed per listing.');
      return;
    }
    const chosen = files.slice(0, remaining);
    try {
      const processedSlots: PhotoSlot[] = [];
      for (const file of chosen) {
        const processed = await compressListingImage(file);
        processedSlots.push({
          id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          previewUrl: processed.previewUrl,
          processed,
        });
      }
      setPhotos((prev) => [...prev, ...processedSlots]);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await handleFiles(files);
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files || []);
    await handleFiles(files);
  };

  const movePhoto = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= photos.length) return;
    setPhotos((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (photos.length === 0) {
      setError('Please add at least 1 photo of your item (up to 6).');
      return;
    }

    const parsed = listingSchema.safeParse({
      title,
      category_id: categoryId,
      condition,
      price_inr: Number(priceStr),
      description,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check your form inputs.');
      return;
    }

    setSubmitting(true);
    try {
      const batchId = `${Date.now()}`;
      const uploadedImages = await Promise.all(
        photos.map(async (slot, index) => {
          if (slot.processed) {
            return uploadListingImage(profile!.id, batchId, slot.processed, index);
          }
          return {
            storage_path: slot.existingStoragePath!,
            thumb_path: slot.existingThumbPath ?? null,
          };
        })
      );

      let resultId = editId;
      if (isEdit && editId) {
        const updated = await updateListing(editId, {
          ...parsed.data,
          images: uploadedImages,
        });
        resultId = updated.id;
      } else {
        const created = await createListing({
          ...parsed.data,
          images: uploadedImages,
        });
        resultId = created.id;
        localStorage.removeItem(DRAFT_KEY);
      }

      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['landing-preview-listings'] });
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      navigate(`/listings/${resultId}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
      <div>
        <span className="inline-flex px-3 py-1 rounded-full bg-brand-tint text-brand text-xs font-bold mb-2">
          Create Listing
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
          {isEdit ? 'Edit your listing' : 'List an item for campus'}
        </h1>
        <p className="text-sm text-ink-secondary">
          Zero fees. Your item appears immediately to HITK students.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-panel bg-surface border border-border-subtle shadow-card p-6 sm:p-8 flex flex-col gap-6"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Left Column: Dashed Image Dropzone + Previews */}
          <div className="md:col-span-5 flex flex-col gap-3">
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              className="border-2 border-dashed border-border-dashed rounded-card bg-surface-soft hover:border-brand/50 transition-colors p-8 flex flex-col items-center justify-center text-center gap-2 cursor-pointer min-h-[220px]"
            >
              <div className="w-12 h-12 rounded-full bg-brand-tint text-brand flex items-center justify-center">
                <CloudUpload className="w-6 h-6" aria-hidden="true" />
              </div>
              <span className="text-sm font-bold text-ink">Click to upload images</span>
              <span className="text-xs text-ink-secondary">(or drag and drop)</span>
              <span className="text-[11px] text-ink-muted mt-1">
                {photos.length}/6 photos • JPEG, PNG, WebP • Max 5 MB
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleFilesSelected}
                className="sr-only"
              />
            </label>

            {photos.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {photos.map((slot, idx) => (
                  <div
                    key={slot.id}
                    className="relative aspect-square rounded-[10px] bg-surface-muted border border-border-subtle overflow-hidden"
                  >
                    <img
                      src={slot.previewUrl}
                      alt={`Upload ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    {idx === 0 && (
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-brand text-[10px] font-bold text-white">
                        COVER
                      </span>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-ink/70 flex items-center justify-between px-1 py-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePhoto(idx, -1)}
                        aria-label="Move photo left"
                        className="p-0.5 text-white disabled:opacity-30"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        aria-label="Remove photo"
                        className="p-0.5 text-brand-blush"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === photos.length - 1}
                        onClick={() => movePhoto(idx, 1)}
                        aria-label="Move photo right"
                        className="p-0.5 text-white disabled:opacity-30"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Title, Category, Price & Condition */}
          <div className="md:col-span-7 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="sell-title" className="text-xs font-bold text-ink">
                Title *
              </label>
              <input
                id="sell-title"
                type="text"
                required
                minLength={5}
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Casio Calculator"
                className="rounded-control bg-surface border border-border-subtle px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sell-category" className="text-xs font-bold text-ink">
                Category
              </label>
              <select
                id="sell-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="rounded-control bg-surface border border-border-subtle px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sell-price" className="text-xs font-bold text-ink">
                  Price (₹) *
                </label>
                <input
                  id="sell-price"
                  type="number"
                  required
                  min={1}
                  max={1000000}
                  step={1}
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  placeholder="e.g. 1200"
                  className="rounded-control bg-surface border border-border-subtle px-3.5 py-2.5 text-sm text-ink tabular-nums placeholder:text-ink-muted focus:border-brand focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="sell-condition" className="text-xs font-bold text-ink">
                  Condition
                </label>
                <select
                  id="sell-condition"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ListingCondition)}
                  className="rounded-control bg-surface border border-border-subtle px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
                >
                  {CONDITIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Full-Width Row: Description + Submit */}
        <div className="flex flex-col gap-4 pt-2 border-t border-border-subtle">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="sell-desc" className="text-xs font-bold text-ink">
              Description
            </label>
            <textarea
              id="sell-desc"
              rows={4}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tell us more about the item..."
              className="rounded-control bg-surface border border-border-subtle px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <div className="p-3 rounded-control bg-surface-soft border border-border-subtle flex gap-2.5 text-xs text-ink-secondary">
            <AlertTriangle className="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="text-ink">Prohibited items:</strong> {PROHIBITED_ITEMS.join(' • ')}.
            </span>
          </div>

          {error && (
            <p role="alert" className="text-sm text-status-sold-text font-medium">
              {error}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-control bg-brand text-white text-sm font-bold hover:bg-brand-hover transition-colors disabled:opacity-50"
            >
              <span>
                {submitting
                  ? 'Publishing...'
                  : isEdit
                  ? 'Save Changes'
                  : 'Create Listing'}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
