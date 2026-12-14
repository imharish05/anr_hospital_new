import React, { lazy, useEffect, useMemo, useState } from 'react';
import TopAnnouncementBar from '../components/TopAnnouncementBar';
import Navbar from '../components/Navbar';
import HeroBanner from '../components/HeroBanner';
import CountdownOfferBanner from '../components/CountdownOfferBanner';
import LazySection from '../components/LazySection';
import LazyCartDrawer from '../components/LazyCartDrawer';
import ProductCollectionSection from '../components/ProductCollectionSection';
import { ProductCollectionSkeleton } from '../components/SkeletonLoaders';
import { fetchCategoriesTree, getCategoryPageLink } from '../services/api';

const ShopByCategory = lazy(() => import('../components/ShopByCategory'));
const ShopByColor = lazy(() => import('../components/ShopByColor'));
const SeenInANR = lazy(() => import('../components/SeenInANR'));
const FaqShippingPerks = lazy(() => import('../components/FaqShippingPerks'));
const Footer = lazy(() => import('../components/Footer'));

const normalizeSlug = (slug = '') => String(slug || '').trim().replace(/^\/+/, '');

const buildHomeSections = (categories = []) => {
  const visible = (categories || [])
    .filter((cat) => cat && cat.showOnHome)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const sections = [];
  const groupIndexMap = new Map();

  for (const cat of visible) {
    const groupKey = String(cat.homeGroup || '').trim().toLowerCase();
    const cleanSlug = normalizeSlug(cat.slug);

    if (groupKey && groupIndexMap.has(groupKey)) {
      const existing = sections[groupIndexMap.get(groupKey)];
      existing.categoryIds.push(cat.id);
      if (cleanSlug) existing.categorySlugs.push(cleanSlug);
      if (!existing.eyebrow && cat.homeEyebrow) existing.eyebrow = cat.homeEyebrow;
      if (!existing.title && cat.homeTitle) existing.title = cat.homeTitle;
      if (!existing.subtitle && (cat.homeSubtitle || cat.description)) {
        existing.subtitle = cat.homeSubtitle || cat.description;
      }
      if (!existing.ctaText && cat.homeCtaText) existing.ctaText = cat.homeCtaText;
      continue;
    }

    const section = {
      key: groupKey ? `group-${groupKey}` : `cat-${cat.id}`,
      anchorId: `${cleanSlug || `category-${cat.id}`}-collection`,
      categoryIds: [cat.id],
      categorySlugs: cleanSlug ? [cleanSlug] : [],
      eyebrow: cat.homeEyebrow || cat.name,
      title: cat.homeTitle || cat.name,
      subtitle: cat.homeSubtitle || cat.description || '',
      ctaText: cat.homeCtaText || `View all ${cat.name.toLowerCase()}`,
      ctaTo: getCategoryPageLink(cat.slug),
    };

    if (groupKey) {
      groupIndexMap.set(groupKey, sections.length);
    }
    sections.push(section);
  }

  return sections;
};

const HomePage = () => {
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    let mounted = true;
    fetchCategoriesTree()
      .then((list) => {
        if (mounted && Array.isArray(list)) setCategories(list);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const homeSections = useMemo(() => buildHomeSections(categories), [categories]);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-800 font-sans antialiased selection:bg-[#1A175A] selection:text-white">
      {/* Above-the-fold: loaded eagerly for fast LCP */}
      <TopAnnouncementBar />
      <Navbar />

      <main className="flex-1">
        <HeroBanner />

        <LazySection anchorId="categories" minHeight={420}>
          <ShopByCategory />
        </LazySection>

        <CountdownOfferBanner />

        <LazySection anchorId="colors" minHeight={520}>
          <ShopByColor />
        </LazySection>

        {homeSections.map((sec, idx) => {
          const bgClass = idx % 2 === 0 ? 'bg-white' : 'bg-[#F8F9FE]';
          return (
            <LazySection
              key={sec.key}
              anchorId={sec.anchorId}
              minHeight={640}
              rootMargin="600px 0px"
              fallback={<ProductCollectionSkeleton bgClass={bgClass} />}
            >
              <ProductCollectionSection
                id={sec.anchorId}
                bgClass={bgClass}
                eyebrow={sec.eyebrow}
                title={sec.title}
                subtitle={sec.subtitle}
                ctaText={sec.ctaText}
                ctaTo={sec.ctaTo}
                categorySlugs={sec.categorySlugs}
                categoryIds={sec.categoryIds}
              />
            </LazySection>
          );
        })}

        <LazySection anchorId="testimonials" minHeight={320}>
          <SeenInANR />
        </LazySection>

        <LazySection anchorId="faq" minHeight={380}>
          <FaqShippingPerks />
        </LazySection>
      </main>

      <LazySection anchorId="footer" minHeight={340} rootMargin="400px 0px">
        <Footer />
      </LazySection>

      <LazyCartDrawer />
    </div>
  );
};

export default HomePage;
