import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, KeyRound, Lock, Mail, MapPin } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { BrandMark } from '../../components/BrandMark';
import {
  checkEmailAndSendOtp,
  devLogin,
  getAuthConfig,
  verifyEmailOtp,
} from '../../lib/marketplaceApi';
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

  const [devEmail, setDevEmail] = useState('dev.student@heritageit.edu.in');
  const [devPassword, setDevPassword] = useState('unitrade-dev');
  const [devIsAdmin, setDevIsAdmin] = useState(false);

  const { data: authConfig } = useQuery({
    queryKey: ['auth-config'],
    queryFn: getAuthConfig,
    staleTime: 60_000,
  });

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

  const handleDevLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await devLogin(devEmail, devPassword, devIsAdmin);
      await refreshAuth();
      navigate(
        res.isNewUser
          ? `/onboarding?redirect=${encodeURIComponent(redirectTarget)}`
          : redirectTarget,
        { replace: true }
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col justify-between">
      <header className="w-full h-[70px] bg-surface border-b border-border-subtle">
        <div className="max-w-[1200px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <Link to="/">
            <BrandMark size={32} />
          </Link>
          <Link
            to="/browse"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-navy transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to browse</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-8 gap-6">
        <div className="w-full max-w-4xl rounded-hero bg-surface border border-border-subtle shadow-card overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left Panel (45%): Dark Navy Campus Hero */}
          <div className="md:col-span-5 relative bg-navy text-white min-h-[220px] md:min-h-[460px] flex flex-col justify-between p-6 overflow-hidden">
            <img
              src="/hero-campus-kit.png"
              alt="Campus drafting kit and scientific calculator"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-35"
            />
            <div className="relative z-10 inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-navy-hover text-[11px] font-bold tracking-wider uppercase text-[#D6D8E4]">
              <MapPin className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span>HITK Students Only</span>
            </div>
            <div className="relative z-10 rounded-card bg-navy-deep/90 border border-white/10 p-4 mt-auto">
              <p className="text-[15px] font-bold text-white leading-snug">
                Campus trades, simplified.
              </p>
              <p className="text-xs text-[#B8BAC8] mt-1">
                Verified @heritageit.edu.in emails only. Meet in person, never online.
              </p>
            </div>
          </div>

          {/* Right Panel (55%): Auth Form */}
          <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center gap-6">
            <div>
              <h1 className="text-2xl sm:text-[28px] font-bold text-navy tracking-tight">
                {step === 'email' ? 'Welcome back!' : 'Enter your login code'}
              </h1>
              <p className="text-sm text-ink-secondary mt-1">
                {step === 'email'
                  ? 'Sign in to your UniTrade account using your Heritage college email.'
                  : `We sent a 6-digit single-use code to ${email}. It expires in 10 minutes.`}
              </p>
            </div>

            {suspendedError && (
              <div
                role="alert"
                className="p-3.5 rounded-control bg-status-sold-bg border border-status-sold-text/30 text-sm text-status-sold-text"
              >
                {suspendedError}
              </div>
            )}

            {step === 'email' ? (
              <form onSubmit={handleRequestOtp} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="login-email" className="text-xs font-semibold text-navy">
                    College Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name.rollno@heritageit.edu.in"
                      className="w-full h-11 rounded-control bg-surface border border-border-subtle pl-10 pr-3.5 text-sm text-navy placeholder:text-ink-muted focus:border-navy focus:outline-none"
                    />
                  </div>
                </div>

                {isDemoMode && (
                  <p className="text-xs text-sage-text bg-sage border border-sage-border px-3.5 py-2.5 rounded-control">
                    Demo Mode: Use any <span className="font-semibold">@heritageit.edu.in</span> email (include <span className="font-semibold">new</span> in the prefix to test onboarding).
                  </p>
                )}

                {error && (
                  <p role="alert" className="text-sm text-status-sold-text">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-control bg-accent hover:bg-accent-hover text-navy text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  {loading ? 'Sending OTP...' : 'Send Login Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="login-otp" className="text-xs font-semibold text-navy">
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
                    className="h-12 rounded-control bg-surface border border-border-subtle px-4 text-center text-lg font-bold tracking-[0.35em] text-navy focus:border-navy focus:outline-none"
                  />
                  <span className="text-xs text-ink-muted">
                    Attempts remaining: {attemptsLeft}/5
                  </span>
                </div>

                {isDemoMode && (
                  <p className="text-xs text-sage-text bg-sage border border-sage-border px-3.5 py-2.5 rounded-control">
                    Demo Mode: Enter <span className="font-bold">123456</span> to verify.
                  </p>
                )}

                {error && (
                  <p role="alert" className="text-sm text-status-sold-text">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading || otp.length !== 6}
                  className="w-full h-11 rounded-control bg-accent hover:bg-accent-hover text-navy text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  {loading ? 'Verifying...' : 'Verify & Enter Marketplace'}
                </button>

                <div className="flex items-center justify-between text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('email');
                      setError(null);
                    }}
                    className="text-ink-secondary hover:text-navy"
                  >
                    Change email
                  </button>
                  <button
                    type="button"
                    disabled={cooldown > 0 || loading}
                    onClick={handleRequestOtp}
                    className="text-navy disabled:text-ink-muted font-semibold"
                  >
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )}

            <div className="pt-4 border-t border-border-subtle flex items-center gap-2 text-xs text-ink-secondary">
              <Lock className="w-3.5 h-3.5 text-sage-text shrink-0" aria-hidden="true" />
              <span>Non-college emails blocked • Email never shown publicly</span>
            </div>
          </div>
        </div>

        {/* Dev Quick Login */}
        {authConfig?.dev_login_enabled && (
          <div className="w-full max-w-4xl rounded-panel bg-surface border border-dashed border-border-dashed p-5 sm:p-6 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-navy uppercase tracking-wider flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                Dev Credentials (No OTP)
              </span>
              <div className="flex flex-wrap gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setDevEmail('dev.student@heritageit.edu.in');
                    setDevIsAdmin(false);
                  }}
                  className="px-3 py-1 rounded-full bg-surface-soft border border-border-subtle hover:border-navy text-ink-body font-medium"
                >
                  Student
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDevEmail('test.buyer@heritageit.edu.in');
                    setDevIsAdmin(false);
                  }}
                  className="px-3 py-1 rounded-full bg-surface-soft border border-border-subtle hover:border-navy text-ink-body font-medium"
                >
                  Test Buyer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDevEmail('dev.admin@heritageit.edu.in');
                    setDevIsAdmin(true);
                  }}
                  className="px-3 py-1 rounded-full bg-surface-soft border border-border-subtle hover:border-navy text-ink-body font-medium"
                >
                  Admin
                </button>
              </div>
            </div>

            <p className="text-xs text-ink-secondary">
              Use <span className="font-semibold text-navy">Student</span> to list an item, then log out and sign in as{' '}
              <span className="font-semibold text-navy">Test Buyer</span> to message &amp; buy it.
            </p>

            <form onSubmit={handleDevLogin} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <input
                type="email"
                required
                aria-label="Dev Email"
                value={devEmail}
                onChange={(e) => setDevEmail(e.target.value)}
                className="sm:col-span-4 h-10 rounded-control bg-surface border border-border-subtle px-3 text-xs text-navy focus:border-navy focus:outline-none"
              />
              <input
                type="password"
                required
                aria-label="Dev Password"
                value={devPassword}
                onChange={(e) => setDevPassword(e.target.value)}
                placeholder="Dev password"
                className="sm:col-span-3 h-10 rounded-control bg-surface border border-border-subtle px-3 text-xs text-navy focus:border-navy focus:outline-none"
              />
              <label className="sm:col-span-2 flex items-center gap-2 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={devIsAdmin}
                  onChange={(e) => setDevIsAdmin(e.target.checked)}
                  className="rounded border-border-subtle text-navy focus:ring-navy"
                />
                <span>Admin</span>
              </label>
              <button
                type="submit"
                disabled={loading}
                className="sm:col-span-3 h-10 rounded-control bg-sage text-sage-text hover:bg-accent hover:text-navy text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {loading ? 'Signing in...' : 'Dev Sign In (Skip OTP)'}
              </button>
            </form>
          </div>
        )}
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
