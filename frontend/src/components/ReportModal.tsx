import React, { useState } from 'react';
import { X } from 'lucide-react';
import { submitReport } from '../lib/marketplaceApi';
import { REPORT_REASONS, type ReportReason, type ReportTargetType } from '../types/domain';

interface ReportModalProps {
  open: boolean;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  onClose: () => void;
}

export function ReportModal({
  open,
  targetType,
  targetId,
  targetLabel,
  onClose,
}: ReportModalProps) {
  const [reason, setReason] = useState<ReportReason>('Prohibited item');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await submitReport({
        target_type: targetType,
        target_id: targetId,
        reason,
        notes: notes.trim(),
      });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy/45 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-panel bg-surface border border-border-subtle shadow-card-hover p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 id="report-modal-title" className="text-xl font-bold text-navy capitalize">
            Report {targetType}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="w-9 h-9 rounded-full bg-surface-muted text-ink-secondary hover:text-navy flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {done ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-sage-text font-medium bg-sage border border-sage-border p-3 rounded-control">
              Thank you. Your report for &ldquo;{targetLabel}&rdquo; has been submitted anonymously to campus moderators.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-control bg-accent hover:bg-accent-hover text-navy text-sm font-semibold"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <p className="text-sm text-ink-secondary">
              Reporting: <span className="text-navy font-semibold">{targetLabel}</span>. Your identity is never shared with the reported user.
            </p>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="report-reason" className="text-xs font-semibold text-ink-secondary uppercase">
                Reason
              </label>
              <select
                id="report-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value as ReportReason)}
                className="rounded-control bg-surface border border-border-subtle px-3 py-2.5 text-sm text-navy focus:border-navy focus:outline-none"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="report-notes" className="text-xs font-semibold text-ink-secondary uppercase">
                Additional details (optional, max 500 chars)
              </label>
              <textarea
                id="report-notes"
                rows={3}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Describe what happened..."
                className="rounded-control bg-surface border border-border-subtle px-3 py-2.5 text-sm text-navy placeholder:text-ink-muted focus:border-navy focus:outline-none"
              />
            </div>

            {error && <p className="text-sm text-status-sold-text font-medium">{error}</p>}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-control bg-surface border border-border-subtle text-sm font-semibold text-navy hover:bg-surface-soft"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 rounded-control bg-accent hover:bg-accent-hover text-navy text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
