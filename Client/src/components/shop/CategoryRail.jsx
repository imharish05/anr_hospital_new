import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid } from 'lucide-react';
import ProductImage from '../ProductImage';
import { getCategoryPageLink, getSubcategoryPageLink } from '../../services/api';
import { normalizeSlug } from './shopShared';

/* ------------------------------------------------------------------ */
/* Category rail: category pills (with photo) + subcategory pills      */
/* ------------------------------------------------------------------ */
const CategoryRail = ({ tree, counts, activeCategory, activeSubSlug, loading }) => {
  const activeRef = useRef(null);

  // keep the active pill visible on small screens
  useEffect(() => {
    if (!activeCategory) return;
    activeRef.current?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [activeCategory?.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const pill = (active) =>
    `flex min-h-12 shrink-0 snap-start items-center gap-2.5 rounded-full border py-1.5 pr-4 pl-1.5 text-[15px] font-medium whitespace-nowrap transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] focus-visible:ring-offset-2 ${
      active
        ? 'border-[#1A175A] bg-[#1A175A] text-white'
        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
    }`;

  const subs = activeCategory?.subcategories || [];
  const subItems = activeCategory
    ? [
        { slug: '', name: `All ${activeCategory.name}`, count: counts.cat[activeCategory.slug] ?? 0 },
        ...subs.map((s) => ({ ...s, count: counts.sub[`${activeCategory.slug}/${s.slug}`] ?? 0 })),
      ]
    : [];

  return (
    <div className="border-b border-slate-200 bg-white">
      <div className="w-full max-w-[1640px] mx-auto px-4 sm:px-6 xl:px-8">
        <nav
          aria-label="Categories"
          className="-mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 py-4 scrollbar-none sm:mx-0 sm:scroll-px-0 sm:px-0"
        >
          <Link
            to="/products"
            ref={!activeCategory ? activeRef : undefined}
            aria-current={!activeCategory ? 'page' : undefined}
            className={pill(!activeCategory)}
          >
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full ${
                !activeCategory ? 'bg-white/15' : 'bg-slate-100'
              }`}
            >
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            </span>
            All
          </Link>

          {loading && tree.length === 0 &&
            [0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="h-12 w-36 shrink-0 animate-pulse rounded-full bg-slate-100" />
            ))}

          {tree.map((cat) => {
            const active = activeCategory && normalizeSlug(activeCategory.slug) === normalizeSlug(cat.slug);
            return (
              <Link
                key={cat.id || cat.slug}
                to={getCategoryPageLink(cat.slug)}
                ref={active ? activeRef : undefined}
                aria-current={active ? 'page' : undefined}
                className={pill(active)}
              >
                <ProductImage
                  src={cat.image}
                  width={96}
                  alt=""
                  containerClassName="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-slate-100"
                  className="h-9 w-9 rounded-full object-cover"
                  iconClassName="h-4 w-4 text-slate-400"
                />
                {cat.name}
              </Link>
            );
          })}
        </nav>

        {subItems.length > 1 && (
          <nav
            aria-label={`${activeCategory.name} types`}
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-4 scrollbar-none sm:mx-0 sm:px-0"
          >
            {subItems.map((s) => {
              const active = activeSubSlug ? normalizeSlug(activeSubSlug) === normalizeSlug(s.slug) : !s.slug;
              return (
                <Link
                  key={s.slug || 'all'}
                  to={s.slug ? getSubcategoryPageLink(activeCategory.slug, s.slug) : getCategoryPageLink(activeCategory.slug)}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-10 shrink-0 inline-flex items-center rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] ${
                    active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {s.name}
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
};

export default CategoryRail;
