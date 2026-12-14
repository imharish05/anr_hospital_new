import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { HEADING, PRICE_STEP, inr } from './shopShared';

/* ------------------------------------------------------------------ */
/* Filter building blocks (same look as the reference)                 */
/* ------------------------------------------------------------------ */
const Option = ({ active, onClick, children, count, swatch }) => {
  const light = swatch && ['#ffffff', '#fff'].includes(String(swatch).toLowerCase());
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className="group flex min-h-10 w-full items-center gap-3 rounded-lg text-left text-[15px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A]"
    >
      <span
        className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ${
          active ? 'border-[#1A175A] bg-[#1A175A]' : 'border-slate-300 bg-white group-hover:border-slate-500'
        }`}
      >
        <span className={`h-1.5 w-1.5 rounded-full bg-white transition-transform duration-200 ${active ? 'scale-100' : 'scale-0'}`} />
      </span>
      {swatch && (
        <span
          className={`h-5 w-5 shrink-0 rounded-full bg-white flex items-center justify-center p-[2px] ${
            active ? 'border-2 border-black' : 'border border-slate-300'
          }`}
        >
          <span
            className="h-full w-full rounded-full"
            style={{
              backgroundColor: swatch,
              boxShadow: light ? 'inset 0 0 0 1px #cbd5e1' : 'inset 0 0 0 1px rgba(0,0,0,0.1)',
            }}
          />
        </span>
      )}
      <span
        className={`flex-1 truncate transition-colors ${
          active ? 'font-semibold text-slate-900' : 'text-slate-700 group-hover:text-slate-900'
        }`}
      >
        {children}
      </span>
      {count !== undefined && <span className="text-xs tabular-nums text-slate-400">{count}</span>}
    </button>
  );
};

/* Collapsible filter group. `badge` shows how many options are selected. */
export const FilterGroup = ({ title, onReset, badge = 0, defaultOpen = true, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = `anr-filter-${String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <section className="border-b border-slate-200 py-4 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex min-h-10 flex-1 items-center gap-2 text-left cursor-pointer rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A]"
        >
          <h3 className={HEADING}>{title}</h3>
          {badge > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1A175A] px-1.5 text-[11px] font-bold text-white tabular-nums">
              {badge}
            </span>
          )}
          <ChevronDown
            aria-hidden="true"
            className={`ml-auto h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          />
        </button>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="shrink-0 text-sm font-semibold text-[#1A175A] hover:underline cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>
      <div id={bodyId} hidden={!open} className="pt-2">
        {children}
      </div>
    </section>
  );
};

/* Multi-select checkbox row with an optional colour swatch and a live count. */
export const CheckOption = ({ checked, onChange, children, count, swatch, disabled = false }) => {
  const light = swatch && ['#ffffff', '#fff'].includes(String(swatch).toLowerCase());
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className="group flex min-h-10 w-full items-center gap-3 rounded-lg text-left text-[15px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span
        className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-200 ${
          checked ? 'border-[#1A175A] bg-[#1A175A]' : 'border-slate-300 bg-white group-hover:border-slate-500'
        }`}
      >
        <svg
          viewBox="0 0 12 12"
          aria-hidden="true"
          className={`h-3 w-3 text-white transition-transform duration-150 ${checked ? 'scale-100' : 'scale-0'}`}
        >
          <path d="M2.5 6.2l2.4 2.4 4.6-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      {swatch && (
        <span
          className="h-5 w-5 shrink-0 rounded-full"
          style={{
            backgroundColor: swatch,
            boxShadow: light ? 'inset 0 0 0 1px #cbd5e1' : 'inset 0 0 0 1px rgba(0,0,0,0.12)',
          }}
        />
      )}
      <span
        className={`flex-1 truncate transition-colors ${
          checked ? 'font-semibold text-slate-900' : 'text-slate-700 group-hover:text-slate-900'
        }`}
      >
        {children}
      </span>
      {count !== undefined && <span className="text-xs tabular-nums text-slate-400">{count}</span>}
    </button>
  );
};

/* Checkbox list for one facet. Long lists collapse behind "Show more". */
export const CheckList = ({ label, options, selected, onToggle, limit = 6 }) => {
  const [expanded, setExpanded] = useState(false);
  const isSelected = (value) => selected.some((s) => s.toLowerCase() === value.toLowerCase());
  const overflow = options.length > limit;
  // Never hide a ticked option behind "Show more"
  const visible = expanded || !overflow
    ? options
    : options.filter((opt, i) => i < limit || isSelected(opt.value));

  return (
    <div role="group" aria-label={label}>
      {visible.map((opt) => {
        const checked = isSelected(opt.value);
        return (
          <CheckOption
            key={opt.value}
            checked={checked}
            onChange={() => onToggle(opt.value)}
            count={opt.count}
            swatch={opt.swatch}
            disabled={!checked && opt.count === 0}
          >
            {opt.value}
          </CheckOption>
        );
      })}
      {overflow && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-1 min-h-10 text-sm font-semibold text-[#1A175A] hover:underline cursor-pointer"
        >
          {expanded ? 'Show less' : `Show more (${options.length - visible.length})`}
        </button>
      )}
    </div>
  );
};

/* Size chips, multi-select. */
export const SizeChips = ({ options, selected, onToggle }) => (
  <div role="group" aria-label="Size" className="grid grid-cols-4 gap-2 pt-1">
    {options.map((opt) => {
      const active = selected.some((s) => s.toLowerCase() === opt.value.toLowerCase());
      return (
        <button
          key={opt.value}
          type="button"
          aria-pressed={active}
          disabled={!active && opt.count === 0}
          onClick={() => onToggle(opt.value)}
          title={`${opt.count} ${opt.count === 1 ? 'item' : 'items'}`}
          className={`min-h-11 rounded-lg border text-sm font-semibold cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] disabled:cursor-not-allowed disabled:opacity-40 ${
            active
              ? 'border-[#1A175A] bg-[#1A175A] text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:border-[#1A175A]'
          }`}
        >
          {opt.value}
        </button>
      );
    })}
  </div>
);

/* ------------------------------------------------------------------ */
/* Price: radio bands + dual-handle slider + custom min / max          */
/* ------------------------------------------------------------------ */
const THUMB = 28; // px, must match the CSS below

export const PriceFilter = ({ minBound, maxBound, step = PRICE_STEP, minVal, maxVal, onLive, onCommit, onReset }) => {
  const hasFilter = minVal > minBound || maxVal < maxBound;
  const span = Math.max(1, maxBound - minBound);
  const pctMin = ((minVal - minBound) / span) * 100;
  const pctMax = ((maxVal - minBound) / span) * 100;
  const pos = (p) => `calc(${p}% + ${THUMB / 2 - (p / 100) * THUMB}px)`;
  const minOnTop = pctMin > 90;

  const [minText, setMinText] = useState(String(minVal));
  const [maxText, setMaxText] = useState(String(maxVal));
  useEffect(() => {
    setMinText(String(minVal));
    setMaxText(String(maxVal));
  }, [minVal, maxVal]);

  const bands = useMemo(() => {
    const round = (v) => Math.round(v / 100) * 100;
    const q = (maxBound - minBound) / 4;
    const edges = [minBound, round(minBound + q), round(minBound + 2 * q), round(minBound + 3 * q), maxBound].filter(
      (v, i, arr) => i === 0 || v > arr[i - 1]
    );
    const out = [];
    for (let i = 0; i < edges.length - 1; i += 1) {
      const lo = edges[i];
      const hi = edges[i + 1];
      let label = `${inr(lo)} – ${inr(hi)}`;
      if (i === 0) label = `Under ${inr(hi)}`;
      else if (i === edges.length - 2) label = `${inr(lo)} & above`;
      out.push({ lo, hi, label });
    }
    return edges.length >= 3 ? out : [];
  }, [minBound, maxBound]);

  const commit = () => onCommit(minVal, maxVal);

  const applyText = (e) => {
    e.preventDefault();
    let lo = Number(minText);
    let hi = Number(maxText);
    if (!Number.isFinite(lo)) lo = minBound;
    if (!Number.isFinite(hi)) hi = maxBound;
    lo = Math.max(minBound, Math.min(lo, maxBound - step));
    hi = Math.min(maxBound, Math.max(hi, lo + step));
    onCommit(lo, hi);
  };

  const numInput =
    'h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 placeholder-slate-400 hover:border-slate-400 focus:border-[#1A175A] focus:outline-none focus:ring-2 focus:ring-[#1A175A]/20 transition-colors';

  return (
    <FilterGroup title="Price" onReset={hasFilter ? onReset : null}>
      <style>{`
        .anr-range{position:absolute;inset:0;width:100%;height:100%;margin:0;background:transparent;pointer-events:none;-webkit-appearance:none;appearance:none;outline:none}
        .anr-range::-webkit-slider-runnable-track{background:transparent;height:${THUMB}px}
        .anr-range::-moz-range-track{background:transparent;height:${THUMB}px}
        .anr-range::-webkit-slider-thumb{pointer-events:auto;-webkit-appearance:none;appearance:none;width:${THUMB}px;height:${THUMB}px;border-radius:9999px;background:#fff;border:4px solid #1A175A;box-shadow:0 2px 8px rgba(26,23,90,.35);cursor:grab;transition:transform .15s}
        .anr-range::-moz-range-thumb{pointer-events:auto;width:${THUMB - 8}px;height:${THUMB - 8}px;border-radius:9999px;background:#fff;border:4px solid #1A175A;box-shadow:0 2px 8px rgba(26,23,90,.35);cursor:grab}
        .anr-range:active::-webkit-slider-thumb{cursor:grabbing;transform:scale(1.1)}
        .anr-range:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 5px rgba(26,23,90,.25)}
        .anr-range:focus-visible::-moz-range-thumb{box-shadow:0 0 0 5px rgba(26,23,90,.25)}
      `}</style>

      <div role="radiogroup" aria-label="Price range">
        <Option active={!hasFilter} onClick={onReset}>Any price</Option>
        {bands.map((b) => (
          <Option key={b.label} active={minVal === b.lo && maxVal === b.hi} onClick={() => onCommit(b.lo, b.hi)}>
            {b.label}
          </Option>
        ))}
      </div>

      <p className="mt-4 mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Custom range</p>

      <div className="relative mx-0.5" style={{ height: THUMB }}>
        <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-2 rounded-full bg-slate-200" />
        <div
          className="absolute top-1/2 -translate-y-1/2 h-2 rounded-full bg-[#1A175A]"
          style={{ left: pos(pctMin), width: `calc(${pos(pctMax)} - ${pos(pctMin)})` }}
        />
        <input
          type="range"
          className="anr-range"
          style={{ zIndex: minOnTop ? 4 : 3 }}
          min={minBound}
          max={maxBound}
          step={step}
          value={minVal}
          aria-label="Minimum price"
          onChange={(e) => onLive(Math.min(Number(e.target.value), maxVal - step), maxVal)}
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
        <input
          type="range"
          className="anr-range"
          style={{ zIndex: 3 }}
          min={minBound}
          max={maxBound}
          step={step}
          value={maxVal}
          aria-label="Maximum price"
          onChange={(e) => onLive(minVal, Math.max(Number(e.target.value), minVal + step))}
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
      </div>

      <form onSubmit={applyText} className="mt-4 flex items-center gap-2">
        <input
          type="number"
          inputMode="numeric"
          min={minBound}
          max={maxBound}
          value={minText}
          onChange={(e) => setMinText(e.target.value)}
          aria-label="Minimum price in rupees"
          placeholder={`₹${minBound}`}
          className={numInput}
        />
        <span className="text-slate-300" aria-hidden="true">–</span>
        <input
          type="number"
          inputMode="numeric"
          min={minBound}
          max={maxBound}
          value={maxText}
          onChange={(e) => setMaxText(e.target.value)}
          aria-label="Maximum price in rupees"
          placeholder={`₹${maxBound}`}
          className={numInput}
        />
        <button
          type="submit"
          className="h-10 shrink-0 rounded-lg border border-slate-300 px-3.5 text-sm font-semibold text-slate-800 hover:border-[#1A175A] cursor-pointer transition-colors"
        >
          Go
        </button>
      </form>
    </FilterGroup>
  );
};
