import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { completeOnboarding, reverifyEnrolment } from '../../lib/marketplaceApi';
import { ACADEMIC_YEARS, DEPARTMENTS, type AcademicYear } from '../../types/domain';

export function OnboardingPage() {
  const { profile, refreshAuth, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect');
  const redirectTarget =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : '/browse';
  const isReverify = Boolean(profile?.reverify_required);

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [department, setDepartment] = useState(profile?.department || DEPARTMENTS[0]);
  const [academicYear, setAcademicYear] = useState<AcademicYear>(
    profile?.academic_year || '1st Year'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isReverify) {
        await reverifyEnrolment(academicYear);
      } else {
        await completeOnboarding({
          full_name: fullName,
          department,
          academic_year: academicYear,
        });
      }
      await refreshAuth();
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-surface text-dark-on-surface flex items-center justify-center p-gutter-lg">
      <div className="w-full max-w-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-xs text-dark-primary flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-success" aria-hidden="true" />
            {isReverify ? 'ANNUAL ENROLMENT CHECK' : 'STUDENT PROFILE SETUP'}
          </span>
          <h1 className="font-headline text-2xl font-semibold text-dark-on-surface">
            {isReverify ? 'Confirm your current academic year' : 'Complete your campus profile'}
          </h1>
          <p className="text-sm text-dark-on-surface-variant">
            {isReverify
              ? 'Your expected graduation window passed. Update your current academic year to keep trading.'
              : 'Other students only see your name, department, and academic year — never your college email.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          {!isReverify && (
            <>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="onboard-name"
                  className="font-mono text-xs text-dark-on-surface-variant uppercase"
                >
                  Full Name
                </label>
                <input
                  id="onboard-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rohan Kulkarni"
                  className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2.5 text-sm text-dark-on-surface focus:border-accent focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="onboard-dept"
                  className="font-mono text-xs text-dark-on-surface-variant uppercase"
                >
                  Department
                </label>
                <select
                  id="onboard-dept"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2.5 text-sm text-dark-on-surface focus:border-accent focus:outline-none"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="onboard-year"
              className="font-mono text-xs text-dark-on-surface-variant uppercase"
            >
              Academic Year
            </label>
            <select
              id="onboard-year"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value as AcademicYear)}
              className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2.5 text-sm text-dark-on-surface focus:border-accent focus:outline-none"
            >
              {ACADEMIC_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          {error && <p className="text-sm text-dark-error">{error}</p>}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void logout()}
              className="px-4 min-h-[44px] rounded bg-dark-surface-container-high border border-dark-outline-variant text-sm text-dark-on-surface"
            >
              Log out
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[44px] rounded bg-dark-primary-container text-dark-on-primary-container text-sm font-medium hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : isReverify ? 'Confirm Enrolment' : 'Enter Marketplace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
