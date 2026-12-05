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
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-black/80 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-lg bg-dark-surface-container-low border border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between">
          <h2 id="report-modal-title" className="font-headline text-xl font-semibold text-dark-on-surface">
            Report {targetType}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="w-9 h-9 rounded bg-dark-surface-container-high text-dark-on-surface flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {done ? (
          <div className="flex flex-col gap-gutter-md">
            <p className="text-sm text-success">
              Thank you. Your report for "{targetLabel}" has been submitted anonymously to campus moderators.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded bg-dark-primary-container text-dark-on-primary-container text-sm font-medium"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <p className="text-sm text-dark-on-surface-variant">
              Reporting: <span className="text-dark-on-surface font-medium">{targetLabel}</span>. Your identity is never shared with the reported user.
            </p>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="report-reason" className="font-mono text-xs text-dark-on-surface-variant uppercase">
                Reason
              </label>
              <select
                id="report-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value as ReportReason)}
                className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2 text-sm text-dark-on-surface focus:border-accent focus:outline-none"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="report-notes" className="font-mono text-xs text-dark-on-surface-variant uppercase">
                Additional details (optional, max 500 chars)
              </label>
              <textarea
                id="report-notes"
                rows={3}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Describe what happened..."
                className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2 text-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:border-accent focus:outline-none"
              />
            </div>

            {error && <p className="text-sm text-dark-error">{error}</p>}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded bg-dark-surface-container-high border border-dark-outline-variant text-sm font-medium text-dark-on-surface"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 rounded bg-dark-error-container text-dark-on-error-container text-sm font-medium disabled:opacity-50"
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
