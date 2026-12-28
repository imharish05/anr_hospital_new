import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Single-row horizontal scrollable tab bar with left/right arrows and edge fade shading.
 */
const ScrollableTabs = ({ tabs, activeTab, onChange, className = '' }) => {
  const scrollRef = useRef(null);
  const [scrollState, setScrollState] = useState({ left: false, right: false });

  const syncScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setScrollState(prev => prev.left === left && prev.right === right ? prev : { left, right });
  };

  useEffect(() => {
    syncScroll();
    window.addEventListener('resize', syncScroll);
    return () => window.removeEventListener('resize', syncScroll);
  }, [tabs.length, activeTab]);

  const scrollByDir = (dir) => {
    scrollRef.current?.scrollBy({ left: dir * 240 });
  };

  return (
    <div className={`relative flex items-center gap-1.5 bg-white p-2 rounded-2xl border border-brand-light shadow-sm ${className}`}>
      <button
        type="button"
        onClick={() => scrollByDir(-1)}
        disabled={!scrollState.left}
        aria-label="Scroll tabs left"
        className="z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 shadow-2xs transition-colors hover:border-[#1a175a] hover:text-[#1a175a] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
      >
        <ChevronLeft size={16} />
      </button>

      <div className="relative flex-1 min-w-0">
        {scrollState.left && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-white via-white/85 to-transparent"
          />
        )}
        {scrollState.right && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-white via-white/85 to-transparent"
          />
        )}

        <div
          ref={scrollRef}
          onScroll={syncScroll}
          role="tablist"
          className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={(e) => {
                  onChange(id);
                  e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' });
                }}
                className={`flex shrink-0 items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-medium rounded-xl whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#1a175a] text-white font-semibold shadow-sm'
                    : 'text-brand-grey hover:text-brand-text hover:bg-neutral-100/80'
                }`}
              >
                {Icon && <Icon size={15} />}
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => scrollByDir(1)}
        disabled={!scrollState.right}
        aria-label="Scroll tabs right"
        className="z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 shadow-2xs transition-colors hover:border-[#1a175a] hover:text-[#1a175a] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
};

export default ScrollableTabs;
