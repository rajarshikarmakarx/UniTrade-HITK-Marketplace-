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
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
      <div>
        <span className="text-xs font-bold text-brand uppercase tracking-wider">
          Account &amp; Privacy
        </span>
        <h1 className="text-[28px] font-bold text-ink tracking-tight mt-1">
          Profile &amp; Settings
        </h1>
      </div>

      <section className="p-6 sm:p-8 rounded-panel bg-surface border border-border-subtle shadow-card flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border-subtle">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-status-available-bg text-status-available-text text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Verified Enrolled Student</span>
          </div>
          <span className="text-xs font-medium text-ink-secondary">
            Valid through May {profile.expected_graduation_year}
          </span>
        </div>

        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="prof-name" className="text-sm font-semibold text-ink">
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
              className="h-11 rounded-control bg-surface border border-border-subtle px-3.5 text-sm text-ink focus:border-brand focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="prof-dept" className="text-sm font-semibold text-ink">
                Department
              </label>
              <select
                id="prof-dept"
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

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prof-year" className="text-sm font-semibold text-ink">
                Academic Year
              </label>
              <select
                id="prof-year"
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
          </div>

          <p className="text-xs text-ink-secondary">
            College email is stored strictly for authentication and is never exposed to other users or API responses.
          </p>

          {message && (
            <p className="text-sm font-medium text-status-available-text">{message}</p>
          )}
          {error && <p className="text-sm font-medium text-status-sold-text">{error}</p>}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 h-11 rounded-control bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => void logout().then(() => navigate('/login'))}
              className="inline-flex items-center gap-1.5 px-4 h-11 rounded-control bg-surface border border-border-subtle hover:border-brand/40 text-sm font-medium text-ink-body transition-colors"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        </form>
      </section>

      <section className="p-6 rounded-panel bg-surface border border-status-sold-text/30 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-status-sold-text">
            Delete Account &amp; Data
          </h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Removes your profile and active listings in accordance with India&apos;s DPDP Act, 2023.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleDeleteAccount()}
          className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-control bg-status-sold-bg text-status-sold-text hover:opacity-85 text-xs font-semibold shrink-0 transition-opacity"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Delete Account</span>
        </button>
      </section>
    </div>
  );
}
