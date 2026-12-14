import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';

const SearchableSelect = ({
  id,
  value,
  onChange,
  options = [],
  placeholder = 'Select...',
  searchPlaceholder = 'Search...',
  disabled = false,
  disabledText,
  emptyText = 'No matching options',
  hasError = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => searchInputRef.current?.focus(), 10);
    }
  }, [open]);

  const normalizedOptions = useMemo(
    () => Array.from(new Set((options || []).map((o) => String(o || '').trim()).filter(Boolean))),
    [options]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((opt) => opt.toLowerCase().includes(q));
  }, [normalizedOptions, query]);

  const displayLabel = disabled && disabledText ? disabledText : (value || placeholder);

  return (
    <div ref={containerRef} className={`relative ${open ? 'z-30' : 'z-auto'}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={`w-full h-11 px-3.5 rounded-xl text-sm flex items-center justify-between text-left transition-all ${
          disabled
            ? 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed'
            : `bg-white border ${
                hasError
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                  : 'border-slate-300 hover:border-slate-400 focus:border-[#1A175A] focus:ring-[#1A175A]/15'
              } focus:outline-none focus:ring-2 cursor-pointer`
        }`}
      >
        <span className={`truncate ${value && !disabled ? 'text-slate-900 font-medium' : 'text-slate-400'}`}>
          {displayLabel}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 ml-2 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && !disabled && (
        <div className="absolute z-30 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <ul role="listbox" className="max-h-56 overflow-y-auto py-1 divide-y divide-slate-50">
            {filteredOptions.length === 0 ? (
              <li className="px-3.5 py-2.5 text-xs text-slate-400 text-center">
                {emptyText}
              </li>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = String(opt).toLowerCase() === String(value || '').toLowerCase();
                return (
                  <li
                    key={opt}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt);
                      setOpen(false);
                    }}
                    className={`px-3.5 py-2 text-xs sm:text-sm flex items-center justify-between cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#1A175A]/5 text-[#1A175A] font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#1A175A] shrink-0 ml-2" />}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
};

export default SearchableSelect;
