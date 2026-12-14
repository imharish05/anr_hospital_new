import React, { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';

/* ------------------------------------------------------------------ */
/* Slide-over side filter drawer (all viewports: mobile through HD)   */
/* ------------------------------------------------------------------ */
const FilterDrawer = ({
  open,
  onClose,
  onReset,
  hasActiveFilters,
  activeCount,
  resultCount,
  returnFocusRef,
  subtitle = 'Refine what you see',
  children,
}) => {
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);
  const closeBtnRef = useRef(null);
  const wasOpenRef = useRef(false);

  if (open && !rendered) {
    setRendered(true);
  }

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let closeRaf = 0;
    let unmountTimer = 0;

    if (open) {
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setVisible(true));
      });
    } else {
      closeRaf = requestAnimationFrame(() => setVisible(false));
      unmountTimer = window.setTimeout(() => setRendered(false), 300);
    }

    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      if (closeRaf) cancelAnimationFrame(closeRaf);
      if (unmountTimer) clearTimeout(unmountTimer);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const focusTimer = window.setTimeout(() => {
        closeBtnRef.current?.focus();
      }, 60);

      const handleKeyDown = (e) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        clearTimeout(focusTimer);
        window.removeEventListener('keydown', handleKeyDown);
        document.body.style.overflow = prevOverflow;
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusRef?.current?.focus({ preventScroll: true });
    }
    return undefined;
  }, [open, onClose, returnFocusRef]);

  if (!rendered) return null;

  return (
    <div
      className="fixed inset-0 z-[60] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Filter products"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] transition-opacity duration-300 ease-out motion-reduce:transition-none ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <aside
        aria-label="Filters"
        className={`fixed inset-y-0 left-0 w-full max-w-[400px] bg-white shadow-2xl border-r border-slate-200 flex flex-col transition-transform duration-300 ease-out will-change-transform motion-reduce:transition-none ${
          visible ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Sticky Drawer Header */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1A175A]/8 text-[#1A175A]">
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold tracking-tight text-[#1A175A]">Filters</h2>
                {activeCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1A175A] px-1.5 text-[11px] font-bold text-white tabular-nums">
                    {activeCount}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onReset}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#1A175A] hover:bg-[#1A175A]/8 cursor-pointer transition-colors"
              >
                Clear all
              </button>
            )}
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close filters"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Filters Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5">
          {children}
        </div>

        {/* Sticky Action Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-slate-200 bg-slate-50/95 backdrop-blur-xs flex items-center gap-3">
          <button
            type="button"
            onClick={onReset}
            disabled={!hasActiveFilters}
            className="h-11 px-5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:border-[#1A175A] hover:text-[#1A175A] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 px-5 rounded-xl bg-[#1A175A] text-white text-sm font-semibold hover:bg-[#282479] shadow-xs cursor-pointer transition-colors"
          >
            See {resultCount} {resultCount === 1 ? 'item' : 'items'}
          </button>
        </div>
      </aside>
    </div>
  );
};

export default FilterDrawer;
