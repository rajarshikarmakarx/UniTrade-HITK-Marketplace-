import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MapPin, ShieldCheck } from 'lucide-react';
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
    <div className="min-h-screen bg-canvas text-ink flex flex-col justify-between">
      <header className="w-full h-[70px] bg-surface border-b border-border-subtle">
        <div className="max-w-[1200px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <Link to="/">
            <BrandMark size={32} />
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-4xl rounded-hero bg-surface border border-border-subtle shadow-card overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left Panel (45%): Dark Navy Campus Artwork */}
          <div className="md:col-span-5 relative bg-navy text-white min-h-[200px] md:min-h-[440px] flex flex-col justify-between p-6 overflow-hidden">
            <img
              src="/hero-campus-kit.png"
              alt="Campus drafting kit and scientific calculator"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-35"
            />
            <div className="relative z-10 inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-navy-hover text-[11px] font-bold tracking-wider uppercase text-[#D6D8E4]">
              <ShieldCheck className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span>{isReverify ? 'Annual Enrolment Check' : 'Profile Setup'}</span>
            </div>
            <div className="relative z-10 rounded-card bg-navy-deep/90 border border-white/10 p-4 mt-auto">
              <p className="text-[15px] font-bold text-white leading-snug">
                Welcome to UniTrade
              </p>
              <p className="text-xs text-[#B8BAC8] mt-1">
                Only your name, department, and year are shown to fellow HITK students.
              </p>
            </div>
          </div>

          {/* Right Panel (55%): Onboarding Form */}
          <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center gap-6">
            <div>
              <h1 className="text-2xl sm:text-[28px] font-bold text-navy tracking-tight">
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
                    <label htmlFor="onboard-name" className="text-xs font-semibold text-navy">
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
                      placeholder="e.g. Aarav Mehta"
                      className="h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-sm text-navy placeholder:text-ink-muted focus:border-navy focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="onboard-dept" className="text-xs font-semibold text-navy">
                      Department
                    </label>
                    <select
                      id="onboard-dept"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-sm text-navy focus:border-navy focus:outline-none"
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
                <label htmlFor="onboard-year" className="text-xs font-semibold text-navy">
                  Academic Year
                </label>
                <select
                  id="onboard-year"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value as AcademicYear)}
                  className="h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-sm text-navy focus:border-navy focus:outline-none"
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
                  className="px-4 h-11 rounded-control bg-surface border border-border-subtle text-sm font-medium text-ink-body hover:bg-surface-soft transition-colors"
                >
                  Log out
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 h-11 rounded-control bg-accent hover:bg-accent-hover text-navy text-sm font-semibold transition-colors disabled:opacity-50"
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

      <footer className="bg-navy text-white">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between gap-4">
          <BrandMark size={30} variant="dark" />
          <p className="inline-flex items-center gap-1.5 text-[13px] text-[#C8CAD8]">
            <MapPin className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
            <span>Made for campus trades. Pay in person, never online.</span>
          </p>
        </div>
      </footer>
    </div>
  );
}
