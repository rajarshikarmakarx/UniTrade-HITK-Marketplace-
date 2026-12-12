import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { BrandMark } from '../../components/BrandMark';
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
    <div className="min-h-screen bg-canvas text-ink flex flex-col justify-between px-4 sm:px-6 lg:px-8 py-6">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <BrandMark />
      </header>

      <main className="flex-1 flex items-center justify-center py-8">
        <div className="w-full max-w-4xl rounded-hero bg-surface border border-border-subtle shadow-card overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left Panel (45%): Campus Artwork */}
          <div className="md:col-span-5 relative bg-canvas min-h-[200px] md:min-h-[440px] flex flex-col justify-between p-6 border-b md:border-b-0 md:border-r border-border-subtle overflow-hidden">
            <img
              src="/campus-clocktower.jpg"
              alt="Heritage campus watercolor illustration"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <div className="relative z-10 inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-surface/90 backdrop-blur-sm border border-border-subtle text-xs font-semibold text-brand">
              <ShieldCheck className="w-3.5 h-3.5 text-status-available-text" aria-hidden="true" />
              <span>{isReverify ? 'Annual Enrolment Check' : 'Profile Setup'}</span>
            </div>
            <div className="relative z-10 rounded-panel bg-surface/90 backdrop-blur-sm border border-border-subtle p-4 mt-auto">
              <p className="font-script text-xl text-brand leading-snug">
                Welcome to the loop ♡
              </p>
              <p className="text-xs text-ink-secondary mt-1">
                Only your name, department, and year are shown to fellow HITK students.
              </p>
            </div>
          </div>

          {/* Right Panel (55%): Onboarding Form */}
          <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center gap-6">
            <div>
              <h1 className="text-2xl sm:text-[28px] font-bold text-ink tracking-tight">
                {isReverify ? 'Confirm your current academic year' : 'Complete your campus profile'}
              </h1>
              <p className="text-sm text-ink-secondary mt-1">
                {isReverify
                  ? 'Your expected graduation window passed. Update your current academic year to keep trading.'
                  : 'Tell classmates who you are — your college email is never exposed publicly.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {!isReverify && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="onboard-name" className="text-sm font-semibold text-ink">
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
                      className="h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="onboard-dept" className="text-sm font-semibold text-ink">
                      Department
                    </label>
                    <select
                      id="onboard-dept"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-sm text-ink focus:border-brand focus:outline-none"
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
                <label htmlFor="onboard-year" className="text-sm font-semibold text-ink">
                  Academic Year
                </label>
                <select
                  id="onboard-year"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value as AcademicYear)}
                  className="h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-sm text-ink focus:border-brand focus:outline-none"
                >
                  {ACADEMIC_YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              {error && <p className="text-sm text-status-sold-text">{error}</p>}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="px-4 h-11 rounded-control bg-surface border border-border-subtle text-sm font-medium text-ink-body hover:border-brand/40 transition-colors"
                >
                  Log out
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 h-11 rounded-control bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  {submitting
                    ? 'Saving...'
                    : isReverify
                    ? 'Confirm Enrolment'
                    : 'Enter Marketplace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-xs text-ink-muted">
        UniTrade • Heritage Campus Marketplace
      </footer>
    </div>
  );
}
