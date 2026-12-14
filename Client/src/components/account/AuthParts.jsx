import React, { useEffect, useId, useState } from 'react';
import TopAnnouncementBar from '../TopAnnouncementBar';
import Navbar from '../Navbar';
import Footer from '../Footer';
import LazyCartDrawer from '../LazyCartDrawer';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

/* Page frame shared by Sign in and Create account */
export const AuthShell = ({ title, subtitle, children, footer }) => (
  <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-slate-800 font-sans antialiased selection:bg-[#1A175A] selection:text-white">
    <TopAnnouncementBar />
    <Navbar />

    <main className="relative flex-1 flex items-start sm:items-center justify-center overflow-hidden bg-gradient-to-br from-[#F4F6FC] via-[#EEF2FA] to-[#E6EEFB] py-10 sm:py-20 px-4 sm:px-6">
      {/* Abstract decorative background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-28 -left-24 h-96 w-96 rounded-full bg-[#1A175A]/[0.07] blur-3xl" />
        <div className="absolute -bottom-32 -right-24 h-[26rem] w-[26rem] rounded-full bg-[#0D9488]/[0.09] blur-3xl" />
        <div className="absolute top-1/3 right-1/4 h-64 w-64 rounded-full bg-[#3B4DA4]/[0.06] blur-2xl" />
        <svg className="absolute inset-0 h-full w-full opacity-[0.35]" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="auth-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="#1A175A" fillOpacity="0.14" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#auth-grid)" />
          <circle cx="12%" cy="22%" r="140" fill="none" stroke="#1A175A" strokeOpacity="0.08" strokeWidth="1.5" />
          <circle cx="88%" cy="78%" r="180" fill="none" stroke="#0D9488" strokeOpacity="0.1" strokeWidth="1.5" />
          <path d="M-80 420 Q 240 280 540 420 T 1200 380" fill="none" stroke="#1A175A" strokeOpacity="0.06" strokeWidth="2" />
        </svg>
      </div>

      <div className="relative z-10 w-full max-w-[560px]">
        <div className="relative overflow-hidden bg-white rounded-3xl border border-slate-200/80 shadow-brand-lg">
          {/* Branded abstract card header */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#0C0A2E] via-[#1A175A] to-[#282479] px-6 py-7 sm:px-10 sm:py-8 text-center text-white">
            <div className="pointer-events-none absolute inset-0" aria-hidden="true">
              <div className="absolute -top-12 -right-12 h-40 w-40 rounded-full bg-teal-400/15 blur-2xl" />
              <div className="absolute -bottom-14 -left-10 h-36 w-36 rounded-full bg-sky-400/15 blur-2xl" />
              <svg className="absolute inset-0 h-full w-full opacity-20" viewBox="0 0 600 180" preserveAspectRatio="none">
                <path d="M0 130 Q 150 70 320 120 T 600 95 L 600 180 L 0 180 Z" fill="#FFFFFF" fillOpacity="0.18" />
                <circle cx="510" cy="40" r="55" fill="none" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="1.5" />
                <circle cx="80" cy="35" r="36" fill="none" stroke="#5EEAD4" strokeOpacity="0.3" strokeWidth="1.5" />
              </svg>
            </div>
            <div className="relative z-10">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-teal-200 mb-3">
                ANR Hospital Garments
              </span>
              <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-white">{title}</h1>
              {subtitle && <p className="text-xs sm:text-sm text-blue-100/85 mt-2 max-w-md mx-auto break-words leading-relaxed">{subtitle}</p>}
            </div>
          </div>

          <div className="p-6 sm:p-10">
            {children}
          </div>
        </div>
        {footer && <div className="mt-5 text-center text-sm text-slate-600">{footer}</div>}
      </div>
    </main>

    <Footer />
    <LazyCartDrawer />
  </div>
);

export const Alert = ({ tone = 'error', children }) => {
  if (!children) return null;
  const isError = tone === 'error';
  const Icon = isError ? AlertCircle : CheckCircle2;
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`mb-5 p-3.5 rounded-xl border text-sm font-medium flex items-start gap-2.5 ${
        isError
          ? 'bg-rose-50 border-rose-200 text-rose-700'
          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
      }`}
    >
      <Icon className={`w-4 h-4 flex-shrink-0 mt-0.5 ${isError ? 'text-rose-600' : 'text-emerald-600'}`} aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
};

export const inputClass = (hasError) =>
  `w-full min-h-12 px-4 text-base sm:text-sm text-slate-900 bg-slate-50/70 focus:bg-white border rounded-xl placeholder-slate-400 transition-all focus:outline-none focus:ring-4 disabled:bg-slate-100 disabled:text-slate-500 ${
    hasError ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : 'border-slate-200/90 hover:border-slate-300 focus:border-[#1A175A] focus:ring-[#1A175A]/10'
  }`;

/* Label above, optional hint, inline error wired up for screen readers */
export const Field = ({ label, optional = false, hint, error, prefix, className = '', ...inputProps }) => {
  const autoId = useId();
  const id = inputProps.id || autoId;
  const describedBy = [error ? `${id}-error` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-semibold text-slate-800 mb-1.5">
        {label}
        {inputProps.required && !optional && (
          <span className="ml-1 text-rose-500 font-bold" aria-hidden="true">*</span>
        )}
        {optional && <span className="ml-1.5 font-normal text-slate-500">(optional)</span>}
      </label>
      <div className="relative">
        {prefix && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 flex items-center pl-4 text-base sm:text-sm font-semibold text-slate-500 pointer-events-none"
          >
            {prefix}
          </span>
        )}
        <input
          {...inputProps}
          id={id}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`${inputClass(Boolean(error))} ${prefix ? 'pl-14' : ''}`}
        />
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-slate-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
};

export const PrimaryButton = ({ loading, loadingText, children, className = '', ...props }) => (
  <button
    {...props}
    disabled={loading || props.disabled}
    className={`w-full min-h-12 px-4 bg-gradient-to-r from-[#1A175A] to-[#2A3686] hover:from-[#141247] hover:to-[#1A175A] text-white font-bold text-sm rounded-xl shadow-lg shadow-[#1A175A]/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] focus-visible:ring-offset-2 ${className}`}
  >
    {loading ? (
      <>
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>{loadingText || 'Please wait…'}</span>
      </>
    ) : (
      children
    )}
  </button>
);

/* Counts down from `seconds` after `start()` is called */
export const useCooldown = () => {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return undefined;
    const timer = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, setLeft];
};

/* Step 2 of both flows: type the emailed 6-digit code */
export const OtpForm = ({ otp, onOtpChange, onSubmit, onResend, onBack, backLabel, submitLabel, loading, cooldown }) => (
  <form onSubmit={onSubmit} noValidate className="space-y-5">
    <div>
      <label htmlFor="otp-input" className="block text-sm font-semibold text-slate-800 mb-1.5 text-center">
        6-digit verification code
      </label>
      <input
        id="otp-input"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        required
        autoFocus
        value={otp}
        onChange={(e) => onOtpChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        placeholder="••••••"
        className="w-full min-h-14 px-4 text-center text-2xl font-bold tracking-[0.3em] text-[#1A175A] bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1A175A] focus:border-transparent transition"
      />
      <p className="mt-2 text-xs text-slate-500 text-center">The code is valid for 10 minutes. Check spam if it has not arrived.</p>
    </div>

    <PrimaryButton type="submit" loading={loading} loadingText="Verifying…" disabled={otp.length < 6}>
      <span>{submitLabel}</span>
      <CheckCircle2 className="w-4 h-4 text-blue-200" aria-hidden="true" />
    </PrimaryButton>

    <div className="flex items-center justify-between gap-3 text-sm">
      <button
        type="button"
        onClick={onBack}
        className="min-h-11 px-1 text-slate-600 hover:text-[#1A175A] font-medium transition cursor-pointer"
      >
        {backLabel}
      </button>
      <button
        type="button"
        onClick={onResend}
        disabled={loading || cooldown > 0}
        className="min-h-11 px-1 text-[#1A175A] hover:text-blue-700 font-bold transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
      >
        {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
      </button>
    </div>
  </form>
);
