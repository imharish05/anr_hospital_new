import { useEffect, useMemo, useRef, useState } from 'react';
import { Link2, Check, ChevronDown, ChevronUp, X } from 'lucide-react';
import api from '../services/api';

const STATIC_LINK_GROUPS = [
  {
    group: 'STOREFRONT PAGES',
    items: [
      { label: 'Home Page', value: '/' },
      { label: 'All Products', value: '/products' },
      { label: 'New Arrivals', value: '/products?newArrival=true' },
      { label: 'Best Sellers', value: '/products?bestSeller=true' },
      { label: 'Featured Products', value: '/products?featured=true' },
      { label: 'Bulk Orders', value: '/bulk-order' },
      { label: 'About Us', value: '/about' },
      { label: 'Contact Us', value: '/contact' },
      { label: 'FAQ', value: '/faq' },
      { label: 'Wishlist', value: '/wishlist' },
      { label: 'Shopping Cart', value: '/cart' },
      { label: 'Checkout', value: '/checkout' },
      { label: 'My Account', value: '/account' },
      { label: 'Login', value: '/login' },
      { label: 'Register', value: '/register' },
    ],
  },
  {
    group: 'HOMEPAGE SECTIONS',
    items: [
      { label: 'Shop by Category', value: '/#categories' },
      { label: 'Special Offer & Countdown', value: '/#special-offer' },
      { label: 'Shop by Color', value: '/#colors' },
      { label: 'Clinician Reviews', value: '/#seen-in-anr' },
      { label: 'FAQ & Shipping Perks', value: '/#faq' },
    ],
  },
  {
    group: 'POLICY PAGES',
    items: [
      { label: 'Shipping & Delivery Policy', value: '/shipping-policy' },
      { label: 'Cancellation & Refund Policy', value: '/cancellation-refund-policy' },
      { label: 'Terms & Conditions', value: '/terms' },
      { label: 'Privacy Policy', value: '/privacy-policy' },
    ],
  },
];

let cachedCategoriesPromise = null;
const loadCategoriesOnce = () => {
  if (!cachedCategoriesPromise) {
    cachedCategoriesPromise = api
      .get('/categories/tree')
      .then((res) => {
        const raw = res.data?.categories || res.data?.data || (Array.isArray(res.data) ? res.data : []);
        return Array.isArray(raw) ? raw : [];
      })
      .catch(() => []);
  }
  return cachedCategoriesPromise;
};

const StorefrontLinkInput = ({
  id,
  value = '',
  onChange,
  placeholder = 'Select a page or type a custom link (e.g. /products)',
  maxLength,
  required = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [categories, setCategories] = useState([]);
  const [filterText, setFilterText] = useState('');
  const wrapperRef = useRef(null);

  useEffect(() => {
    let alive = true;
    loadCategoriesOnce().then((list) => {
      if (alive) setCategories(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onDocMouseDown = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const allGroups = useMemo(() => {
    const catItems = [];
    categories.forEach((cat) => {
      if (!cat?.slug) return;
      catItems.push({
        label: cat.name || cat.slug,
        value: `/products/${cat.slug}`,
      });
      if (Array.isArray(cat.subcategories)) {
        cat.subcategories.forEach((sub) => {
          if (!sub?.slug) return;
          catItems.push({
            label: `${cat.name || cat.slug} → ${sub.name || sub.slug}`,
            value: `/products/${cat.slug}/${sub.slug}`,
          });
        });
      }
    });

    if (catItems.length === 0) return STATIC_LINK_GROUPS;
    return [
      STATIC_LINK_GROUPS[0],
      { group: 'CATEGORIES & SUBCATEGORIES', items: catItems },
      ...STATIC_LINK_GROUPS.slice(1),
    ];
  }, [categories]);

  const filteredGroups = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return allGroups;
    return allGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.value.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [allGroups, filterText]);

  const handleSelect = (val) => {
    onChange(val);
    setFilterText('');
    setOpen(false);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          value={value}
          maxLength={maxLength}
          required={required}
          placeholder={placeholder}
          onFocus={() => {
            setFilterText('');
            setOpen(true);
          }}
          onChange={(e) => {
            const next = e.target.value;
            onChange(next);
            setFilterText(next);
            if (!open) setOpen(true);
          }}
          className={`w-full border border-brand-light px-3 py-2 pr-14 text-sm focus:outline-none focus:border-[#1a175a] rounded-sm bg-white ${className}`}
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setFilterText('');
                setOpen(true);
              }}
              aria-label="Clear link"
              className="p-1 text-neutral-400 hover:text-neutral-700 rounded cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setFilterText('');
              setOpen((prev) => !prev);
            }}
            aria-label="Toggle link suggestions"
            className="p-1 text-neutral-400 hover:text-neutral-700 rounded cursor-pointer"
          >
            {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-neutral-200 bg-white shadow-xl py-1.5">
          {filteredGroups.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-neutral-500">
              No matching preset — press Enter or keep typing to use custom link{' '}
              <span className="font-mono font-semibold text-neutral-800">{value}</span>.
            </div>
          ) : (
            filteredGroups.map((group) => (
              <div key={group.group} className="mb-1 last:mb-0">
                <div className="px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400 bg-neutral-50/70">
                  {group.group}
                </div>
                {group.items.map((item) => {
                  const isSelected = value === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => handleSelect(item.value)}
                      className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-amber-50/70 text-neutral-900 font-semibold'
                          : 'text-neutral-700 hover:bg-neutral-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0 truncate">
                        {isSelected ? (
                          <Check size={14} className="text-amber-600 shrink-0" />
                        ) : (
                          <Link2 size={14} className="text-neutral-400 shrink-0" />
                        )}
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="shrink-0 rounded bg-neutral-100 px-2 py-0.5 font-mono text-[11px] text-neutral-500 max-w-[55%] truncate">
                        {item.value}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default StorefrontLinkInput;
