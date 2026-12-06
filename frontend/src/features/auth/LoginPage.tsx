import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { checkEmailAndSendOtp, verifyEmailOtp } from '../../lib/marketplaceApi';
import { isDemoMode } from '../../lib/authStorage';

export function LoginPage() {
  const { isAuthenticated, onboarded, suspendedError, refreshAuth } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect');
  const redirectTarget =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : '/browse';

  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [attemptsLeft, setAttemptsLeft] = useState(5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(
        onboarded
          ? redirectTarget
          : `/onboarding?redirect=${encodeURIComponent(redirectTarget)}`,
        { replace: true }
      );
    }
  }, [isAuthenticated, onboarded, navigate, redirectTarget]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await checkEmailAndSendOtp(email);
      setStep('otp');
      setCooldown(60);
      setAttemptsLeft(5);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (attemptsLeft <= 0) {
      setError('Maximum verification attempts reached. Request a new OTP.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await verifyEmailOtp(email, otp);
      await refreshAuth();
      navigate(
        res.isNewUser
          ? `/onboarding?redirect=${encodeURIComponent(redirectTarget)}`
          : redirectTarget,
        { replace: true }
      );
    } catch (err) {
      setAttemptsLeft((a) => Math.max(0, a - 1));
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-surface text-dark-on-surface flex flex-col justify-between p-gutter-lg">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between">
        <Link to="/" className="flex items-center gap-gutter-sm">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-dark-surface-container-high border border-dark-outline-variant font-mono text-xs font-semibold text-dark-primary">
            [U]
          </span>
          <span className="font-headline text-lg font-semibold text-dark-on-surface">
            UniTrade
          </span>
        </Link>
        <Link to="/browse" className="font-mono text-xs text-success flex items-center gap-1.5 hover:underline">
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          BROWSE LISTINGS
        </Link>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center py-10 gap-8">
        <div className="w-full max-w-md rounded-lg bg-dark-surface-container-low border border-dark-outline-variant p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-1.5 text-center">
            <span className="font-mono text-xs text-success">● STUDENTS-ONLY ACCESS</span>
            <h1 className="font-headline text-2xl font-semibold text-dark-on-surface">
              {step === 'email' ? 'Sign in with your college ID' : 'Enter 6-digit OTP'}
            </h1>
            <p className="text-sm text-dark-on-surface-variant">
              {step === 'email'
                ? 'Verify your college email to browse listings, post items, and message sellers privately.'
                : `We sent a single-use code to ${email}. It expires in 10 minutes.`}
            </p>
          </div>

          {suspendedError && (
            <div
              role="alert"
              className="p-3 rounded bg-dark-error-container/40 border border-dark-error text-sm text-dark-error"
            >
              {suspendedError}
            </div>
          )}

          {step === 'email' ? (
            <form onSubmit={handleRequestOtp} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="login-email"
                  className="font-mono text-xs text-dark-on-surface-variant uppercase"
                >
                  College Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name.rollno@heritageit.edu.in"
                  className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2.5 text-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:border-accent focus:outline-none"
                />
              </div>

              {isDemoMode && (
                <p className="font-mono text-xs text-dark-primary bg-dark-surface-container p-2.5 rounded border border-dark-outline-variant">
                  Demo Mode: Use any `@heritageit.edu.in` email (include `new` in the prefix to test onboarding).
                </p>
              )}

              {error && (
                <p role="alert" className="text-sm text-dark-error">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] py-2.5 rounded bg-dark-primary-container text-dark-on-primary-container text-sm font-medium hover:opacity-90 disabled:opacity-50"
              >
                {loading ? 'Sending OTP...' : 'Send Login Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="login-otp"
                  className="font-mono text-xs text-dark-on-surface-variant uppercase"
                >
                  One-Time Passcode (6 digits)
                </label>
                <input
                  id="login-otp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-2.5 text-center font-mono text-lg tracking-widest text-dark-on-surface focus:border-accent focus:outline-none"
                />
                <span className="font-mono text-xs text-dark-on-surface-variant">
                  Attempts remaining: {attemptsLeft}/5
                </span>
              </div>

              {isDemoMode && (
                <p className="font-mono text-xs text-dark-primary bg-dark-surface-container p-2.5 rounded border border-dark-outline-variant">
                  Demo Mode: Enter <span className="font-bold">123456</span> to verify.
                </p>
              )}

              {error && (
                <p role="alert" className="text-sm text-dark-error">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full min-h-[44px] py-2.5 rounded bg-dark-primary-container text-dark-on-primary-container text-sm font-medium hover:opacity-90 disabled:opacity-50"
              >
                {loading ? 'Verifying...' : 'Verify & Enter Marketplace'}
              </button>

              <div className="flex items-center justify-between text-xs font-mono">
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setError(null);
                  }}
                  className="text-dark-on-surface-variant hover:text-dark-on-surface"
                >
                  Change email
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || loading}
                  onClick={handleRequestOtp}
                  className="text-dark-primary disabled:text-dark-on-surface-variant"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          <div className="pt-3 border-t border-dark-outline-variant flex items-center justify-center gap-1.5 text-dark-on-surface-variant">
            <Lock className="w-3.5 h-3.5 text-dark-primary shrink-0" aria-hidden="true" />
            <span className="font-mono text-xs">
              Non-college emails blocked • Email never shown publicly
            </span>
          </div>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto text-center">
        <span className="font-mono text-xs text-dark-on-surface-variant">
          [U] UniTrade • Internal Campus Marketplace
        </span>
      </footer>
    </div>
  );
}
