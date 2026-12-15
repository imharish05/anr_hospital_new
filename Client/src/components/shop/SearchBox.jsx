import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import ProductImage from '../ProductImage';
import { HEADING, inr } from './shopShared';

/* ------------------------------------------------------------------ */
/* Search with live, informative suggestions                           */
/* ------------------------------------------------------------------ */
const highlight = (text, q) => {
  const str = String(text || '');
  if (!q) return str;
  const i = str.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return str;
  return (
    <>
      {str.slice(0, i)}
      <mark className="bg-blue-100 text-inherit rounded-sm px-0.5">{str.slice(i, i + q.length)}</mark>
      {str.slice(i + q.length)}
    </>
  );
};

const SearchBox = ({ value, onChange, products, ideas }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const q = value.trim();

  const allMatches = useMemo(() => {
    if (!q) return [];
    const lq = q.toLowerCase();
    return products.filter((p) =>
      [p.name, p.category, p.subCategory, p.sku, p.shortDescription, p.description, p.fabric, ...(p.styles || [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(lq)
    );
  }, [products, q]);
  const matches = allMatches.slice(0, 5);

  useEffect(() => {
    setCursor(-1);
  }, [q]);

  // Close on outside click
  useEffect(() => {
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Press "/" anywhere to jump to search
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (e.key === '/' && tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const goTo = (p) => {
    setOpen(false);
    navigate(`/product/${p.slug || p.id}`);
  };

  const onKeyDown = (e) => {
    if (e.nativeEvent && e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    } else if (e.key === 'ArrowDown' && matches.length) {
      e.preventDefault();
      setOpen(true);
      setCursor((c) => (c + 1) % matches.length);
    } else if (e.key === 'ArrowUp' && matches.length) {
      e.preventDefault();
      setCursor((c) => (c <= 0 ? matches.length - 1 : c - 1));
    } else if (e.key === 'Enter') {
      if (cursor >= 0 && matches[cursor]) {
        e.preventDefault();
        goTo(matches[cursor]);
      } else {
        setOpen(false);
      }
    }
  };

  return (
    <div ref={wrapRef} className="relative w-full">
      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls="anr-search-list"
        aria-label="Search garments"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search scrubs, lab coats, colours…"
        className="w-full h-11 pl-10 pr-14 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder-slate-400 hover:border-slate-400 focus:border-[#1A175A] focus:outline-none focus:ring-2 focus:ring-[#1A175A]/20 transition-colors"
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
          aria-label="Clear search"
          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      ) : (
        <kbd className="hidden sm:block absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-400">
          /
        </kbd>
      )}

      {open && (
        <div
          id="anr-search-list"
          role="listbox"
          className="absolute left-0 right-0 top-full mt-2 z-50 bg-white border border-slate-200 rounded-xl shadow-lg shadow-slate-900/5 overflow-hidden"
        >
          {!q ? (
            <div className="p-4">
              <p className={HEADING}>Popular searches</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {ideas.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => {
                      onChange(idea);
                      inputRef.current?.focus();
                    }}
                    className="px-3 py-1.5 rounded-full border border-slate-200 text-xs font-medium text-slate-700 hover:border-[#1A175A] hover:text-[#1A175A] cursor-pointer transition-colors"
                  >
                    {idea}
                  </button>
                ))}
              </div>
              <p className="mt-4 text-xs text-slate-400">
                Search by name, fabric, colour or SKU. Press <kbd className="px-1 rounded border border-slate-200 bg-slate-50 font-semibold">/</kbd> anytime to search.
              </p>
            </div>
          ) : matches.length === 0 ? (
            <div className="p-4">
              <p className="text-sm font-semibold text-slate-800">No garments found for “{q}”</p>
              <p className="mt-1 text-xs text-slate-500">Check the spelling, or try one of these:</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {ideas.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => onChange(idea)}
                    className="px-3 py-1.5 rounded-full border border-slate-200 text-xs font-medium text-slate-700 hover:border-[#1A175A] hover:text-[#1A175A] cursor-pointer transition-colors"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <p className="px-4 pt-3 pb-2 text-xs text-slate-500">
                <span className="font-bold text-[#1A175A]">{allMatches.length}</span>{' '}
                {allMatches.length === 1 ? 'garment matches' : 'garments match'} “{q}”
              </p>
              <ul>
                {matches.map((p, i) => (
                  <li key={p.id} role="option" aria-selected={cursor === i}>
                    <button
                      type="button"
                      onClick={() => goTo(p)}
                      onMouseEnter={() => setCursor(i)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left cursor-pointer transition-colors ${
                        cursor === i ? 'bg-slate-100' : 'hover:bg-slate-50'
                      }`}
                    >
                      <ProductImage
                        src={p.image}
                        width={96}
                        alt=""
                        containerClassName="w-11 h-11 rounded-md flex-shrink-0 overflow-hidden"
                        className="w-11 h-11 rounded-md object-cover bg-slate-100"
                        iconClassName="w-4 h-4 text-slate-400"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900 truncate">{highlight(p.name, q)}</span>
                        <span className="block text-xs text-slate-500 truncate">
                          {[p.category, p.subCategory].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="text-sm font-bold text-[#1A175A] flex-shrink-0">{inr(p.price)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-100 text-xs text-slate-500">
                <span>
                  {allMatches.length > matches.length
                    ? `+${allMatches.length - matches.length} more shown in the grid below`
                    : 'All matches shown in the grid below'}
                </span>
                <span className="hidden sm:inline">
                  <kbd className="px-1 rounded border border-slate-200 bg-slate-50 font-semibold">↑</kbd>{' '}
                  <kbd className="px-1 rounded border border-slate-200 bg-slate-50 font-semibold">↓</kbd> to browse
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default SearchBox;
