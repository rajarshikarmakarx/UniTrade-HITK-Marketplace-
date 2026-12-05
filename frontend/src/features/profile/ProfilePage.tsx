import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { deleteMyAccount, updateMyProfile } from '../../lib/marketplaceApi';
import { ACADEMIC_YEARS, DEPARTMENTS, type AcademicYear } from '../../types/domain';

export function ProfilePage() {
  const { profile, refreshAuth, logout } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [department, setDepartment] = useState(profile?.department || DEPARTMENTS[0]);
  const [academicYear, setAcademicYear] = useState<AcademicYear>(
    profile?.academic_year || '1st Year'
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await updateMyProfile({
        full_name: fullName,
        department,
        academic_year: academicYear,
      });
      await refreshAuth();
      setMessage('Profile updated.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (
      !window.confirm(
        'Permanently delete your account and remove all your active listings? This cannot be undone.'
      )
    ) {
      return;
    }
    await deleteMyAccount();
    await refreshAuth();
    navigate('/login', { replace: true });
  };

  return (
    <div className="max-w-3xl mx-auto px-gutter-md sm:px-gutter-lg py-8 flex flex-col gap-gutter-lg">
      <div>
        <span className="font-mono text-xs text-dark-primary uppercase">ACCOUNT & PRIVACY</span>
        <h1 className="font-headline text-3xl font-semibold text-dark-on-surface">
          Profile & Settings
        </h1>
      </div>

      <section className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-dark-outline-variant">
          <div className="flex items-center gap-2 text-success font-mono text-xs">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>VERIFIED ENROLLED STUDENT</span>
          </div>
          <span className="font-mono text-xs text-dark-on-surface-variant">
            Valid through May {profile.expected_graduation_year}
          </span>
        </div>

        <form onSubmit={handleSave} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="prof-name" className="font-mono text-xs text-dark-on-surface-variant uppercase">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2.5 text-sm text-dark-on-surface focus:border-accent focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="prof-dept" className="font-mono text-xs text-dark-on-surface-variant uppercase">
                Department
              </label>
              <select
                id="prof-dept"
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

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prof-year" className="font-mono text-xs text-dark-on-surface-variant uppercase">
                Academic Year
              </label>
              <select
                id="prof-year"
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
          </div>

          <p className="font-mono text-xs text-dark-on-surface-variant">
            College email is stored strictly for authentication and is never exposed to other users or API responses.
          </p>

          {message && <p className="text-sm text-success">{message}</p>}
          {error && <p className="text-sm text-dark-error">{error}</p>}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="px-5 min-h-[44px] rounded bg-dark-primary-container text-dark-on-primary-container text-sm font-medium hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => void logout().then(() => navigate('/login'))}
              className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded bg-dark-surface-container-high border border-dark-outline-variant text-sm text-dark-on-surface"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        </form>
      </section>

      <section className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-error/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-title text-base font-semibold text-dark-error">
            Delete Account & Data
          </h2>
          <p className="text-xs text-dark-on-surface-variant">
            Removes your profile and active listings in accordance with India's DPDP Act, 2023.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleDeleteAccount()}
          className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded bg-dark-error-container text-dark-on-error-container text-xs font-medium shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Delete Account</span>
        </button>
      </section>
    </div>
  );
}
