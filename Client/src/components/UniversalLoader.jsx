import React from 'react';
import anrLogo from '../assets/anr-logo.jpg';

/**
 * Clean, medical-themed Heartbeat & ECG Pulse Universal Loader for ANR Hospital Garments.
 * Used for Suspense route transitions, initial boot, and blocking global operations.
 */
export const UniversalLoaderOverlay = ({
  message = 'Loading...',
  fullScreen = true,
  transparent = false,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      className={`${
        fullScreen ? 'fixed inset-0 z-[9998]' : 'min-h-[60vh] w-full'
      } flex flex-col items-center justify-center px-4 ${
        transparent ? 'bg-white/85 backdrop-blur-sm' : 'bg-white/95 backdrop-blur-md'
      }`}
    >
      {/* Heartbeat emblem with outward pulse rings */}
      <div className="relative flex items-center justify-center w-32 h-32 sm:w-36 sm:h-36">
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full border-2 border-[#28B8B5]/60 animate-heartbeat-ring"
        />
        <span
          aria-hidden="true"
          className="absolute inset-2 rounded-full border border-[#1A175A]/25 animate-heartbeat-ring"
          style={{ animationDelay: '0.24s' }}
        />
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white shadow-md shadow-[#1A175A]/10 ring-1 ring-slate-200/80 flex items-center justify-center overflow-hidden p-2 animate-heartbeat">
          <img
            src={anrLogo}
            alt="ANR Hospital Garments"
            className="w-full h-full object-contain rounded-full"
          />
        </div>
      </div>

      {/* Animated ECG / Cardiac Monitor Trace */}
      <div className="mt-4 w-36 h-9 flex items-center justify-center" aria-hidden="true">
        <svg
          viewBox="0 0 140 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full overflow-visible"
        >
          <defs>
            <linearGradient id="anr-ecg-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1A175A" stopOpacity="0.25" />
              <stop offset="45%" stopColor="#28B8B5" stopOpacity="1" />
              <stop offset="100%" stopColor="#1A175A" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          {/* Faint baseline trace */}
          <path
            d="M4 20 L34 20 L41 14 L47 20 L54 20 L60 5 L67 32 L74 11 L79 20 L87 20 L94 15 L100 20 L136 20"
            stroke="#E2E8F0"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Live sweeping heartbeat waveform */}
          <path
            d="M4 20 L34 20 L41 14 L47 20 L54 20 L60 5 L67 32 L74 11 L79 20 L87 20 L94 15 L100 20 L136 20"
            stroke="url(#anr-ecg-grad)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-ecg-pulse"
          />
        </svg>
      </div>

      <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#1A175A]">
        ANR Hospital Garments
      </p>
      {message && (
        <p className="mt-1 text-xs font-medium text-slate-500 flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block w-1.5 h-1.5 rounded-full bg-[#28B8B5] animate-heartbeat"
          />
          {message}
        </p>
      )}
    </div>
  );
};

/**
 * Sleek top progress bar shown during background API fetches and route transitions.
 */
export const TopProgressBar = ({ active = false }) => {
  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-[9999] h-[2.5px] bg-slate-200/50 overflow-hidden pointer-events-none"
    >
      <div className="h-full w-1/3 bg-gradient-to-r from-[#1A175A] via-[#28B8B5] to-[#1A175A] rounded-full animate-universal-progress" />
    </div>
  );
};

const UniversalLoader = ({ isBarVisible, isBlocking, message }) => (
  <>
    <TopProgressBar active={isBarVisible} />
    {isBlocking && <UniversalLoaderOverlay message={message} fullScreen transparent />}
  </>
);

export default UniversalLoader;
