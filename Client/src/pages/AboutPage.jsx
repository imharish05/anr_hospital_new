import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import Breadcrumbs from '../components/Breadcrumbs';
import useStorefrontSetting from '../hooks/useStorefrontSetting';
import { AnimatedText, ScrollReveal } from '../components/MotionPrimitives';
import { fetchBanners, fetchCategoriesTree, getImageUrl } from '../services/api';
import { ABOUT_DEFAULTS } from '../content/aboutDefaults';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronRight,
  ClipboardList,
  Clock,
  Factory,
  FlaskConical,
  GraduationCap,
  HeartPulse,
  Mail,
  MapPin,
  Phone,
  Plus,
  Ruler,
  Scissors,
  ShieldCheck,
  Shirt,
  Sparkles,
  Target,
  Truck,
} from 'lucide-react';

/* The store's own product photographs, used until an admin uploads About images */
const PHOTOS = {
  heroMain: '/uploads/settings/6d370ca0-33c5-47cd-9daa-c728e5e5ab8f.png',
  heroTop: '/about/lab-coat.jpg',
  heroBottom: '/uploads/settings/6d370ca0-33c5-47cd-9daa-c728e5e5ab8f.png',
  who: '/about/scrub-navy.jpg',
  whoInset: '/uploads/settings/6d370ca0-33c5-47cd-9daa-c728e5e5ab8f.png',
  missionMain: '/uploads/settings/mission-gown.jpg',
  missionAccent: '/about/scrub-cargo.jpg',
};

const FALLBACK_RANGE = [
  'Scrub suits',
  'Doctor aprons and lab coats',
  'Underscrubs',
  'Patient gowns',
  'Patient pant and shirt sets',
];

const ORDER_STEPS = [
  {
    icon: ClipboardList,
    title: 'Send us your list',
    text: 'Garment types, colours by department and rough quantities. A photo of what your team wears today helps.',
  },
  {
    icon: Ruler,
    title: 'Agree sizes and embroidery',
    text: 'We reply with sizing for each garment and a price for the quantity. Tell us the names, departments or hospital logo to embroider.',
  },
  {
    icon: Truck,
    title: 'GST invoice and dispatch',
    text: 'Every order ships with a GST invoice carrying your GSTIN. Plain garments leave first; embroidered sets follow once stitched.',
  },
];

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const list = (value) => (Array.isArray(value) ? value.map((v) => text(v)).filter(Boolean) : []);

// Placeholder copy of an unrelated brand that old builds stored. Never show it here.
const isLegacySeed = (data) =>
  /twin a apparels/i.test(text(data?.hero?.eyebrow)) || /men's wear, kid's wear/i.test(text(data?.hero?.text));

/* Admin content wins field by field; anything left blank falls back to the default */
const mergeAbout = (remote) => {
  const d = ABOUT_DEFAULTS;
  const r = remote && typeof remote === 'object' && !isLegacySeed(remote) ? remote : {};
  const pick = (a, b) => text(a) || b;
  const tags = (Array.isArray(r.hero?.tags) ? r.hero.tags : []).filter((t) => text(t?.title));
  const address = Array.isArray(r.office?.address)
    ? list(r.office.address)
    : text(r.office?.address).split('\n').map((line) => line.trim()).filter(Boolean);

  return {
    hero: {
      eyebrow: pick(r.hero?.eyebrow, d.hero.eyebrow),
      title: pick(r.hero?.title, d.hero.title),
      text: pick(r.hero?.text, d.hero.text),
      imageUrl: text(r.hero?.imageUrl),
      tags: tags.length ? tags : d.hero.tags,
    },
    who: {
      eyebrow: pick(r.who?.eyebrow, d.who.eyebrow),
      title: pick(r.who?.title, d.who.title),
      text: pick(r.who?.text, d.who.text),
      imageUrl: text(r.who?.imageUrl),
      insetImageUrl: text(r.who?.insetImageUrl),
      whatWeMakeTitle: pick(r.who?.whatWeMakeTitle, d.who.whatWeMakeTitle),
      whatWeMakeItems: Array.isArray(r.who?.whatWeMakeItems) && r.who.whatWeMakeItems.filter((i) => text(i?.name)).length
        ? r.who.whatWeMakeItems.filter((i) => text(i?.name)).map((i) => ({ name: text(i.name), href: text(i.href) || '/products' }))
        : d.who.whatWeMakeItems,
      pillars: Array.isArray(r.who?.pillars) && r.who.pillars.filter((p) => text(p?.title)).length
        ? r.who.pillars.filter((p) => text(p?.title)).map((p) => ({ title: text(p.title), sub: text(p.sub), icon: text(p.icon) || 'shield' }))
        : d.who.pillars,
    },
    fabrics: {
      eyebrow: pick(r.fabrics?.eyebrow, d.fabrics.eyebrow),
      title: pick(r.fabrics?.title, d.fabrics.title),
      text: pick(r.fabrics?.text, d.fabrics.text),
      list: list(r.fabrics?.list).length ? list(r.fabrics.list) : d.fabrics.list,
    },
    mission: pick(r.mission, d.mission),
    missionTitle: pick(r.missionTitle, d.missionTitle),
    valuesTitle: pick(r.valuesTitle, d.valuesTitle),
    values: list(r.values).length ? list(r.values) : d.values,
    missionImages: {
      main: text(r.missionImages?.main),
      accent: text(r.missionImages?.accent),
      anrCare: text(r.missionImages?.anrCare),
      inHouse: text(r.missionImages?.inHouse),
    },
    bulkSection: {
      eyebrow: pick(r.bulkSection?.eyebrow, 'For hospitals, clinics and colleges'),
      titleLine1: pick(r.bulkSection?.titleLine1, 'Ordering uniforms'),
      titleLine2: pick(r.bulkSection?.titleLine2, 'for a whole team'),
      text: pick(
        r.bulkSection?.text,
        'A department order runs the same way every time, from the first message to the cartons reaching your stores.'
      ),
      button: pick(r.bulkSection?.button, 'Request a bulk quote'),
      to: pick(r.bulkSection?.to, '/bulk-order'),
      steps:
        Array.isArray(r.bulkSection?.steps) && r.bulkSection.steps.length
          ? r.bulkSection.steps.map((s, idx) => ({
              title: pick(s?.title, ORDER_STEPS[idx]?.title || ''),
              text: pick(s?.text, ORDER_STEPS[idx]?.text || ''),
              icon: ORDER_STEPS[idx]?.icon || ClipboardList,
            }))
          : ORDER_STEPS,
    },
    contact: {
      eyebrow: pick(r.contact?.eyebrow, d.contact.eyebrow),
      title: pick(r.contact?.title, d.contact.title),
      text: pick(r.contact?.text, d.contact.text),
      button: pick(r.contact?.button, d.contact.button),
      to: pick(r.contact?.to, d.contact.to),
    },
    office: {
      label: pick(r.office?.label, d.office.label),
      address,
      phone: text(r.office?.phone),
      email: text(r.office?.email),
      mapsUrl: text(r.office?.mapsUrl),
    },
  };
};

/* "**words**" in the admin mission field become the emphasised part of the sentence */
const Emphasised = ({ value, className }) =>
  String(value || '')
    .split(/\*\*(.+?)\*\*/g)
    .map((part, i) =>
      i % 2 === 1 ? (
        <span key={i} className={className}>
          {part}
        </span>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      )
    );

const Photo = ({ src, alt, className = '', eager = false }) => (
  <div className={`group overflow-hidden rounded-2xl bg-slate-100 ${className}`}>
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className="h-full w-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
    />
  </div>
);

const Eyebrow = ({ children, tone = 'light' }) => (
  <p
    className={`text-xs font-semibold uppercase tracking-[0.22em] ${
      tone === 'dark' ? 'text-sky-300' : 'text-blue-700'
    }`}
  >
    {children}
  </p>
);

const primaryBtn =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2';

const AboutPage = () => {
  const { data: aboutData } = useStorefrontSetting('about');
  const { data: storefront } = useStorefrontSetting('storefront');
  const { data: fabricData } = useStorefrontSetting('fabric_features');
  const { data: instData } = useStorefrontSetting('institutions');
  const { data: tierData } = useStorefrontSetting('bulk_tiers');

  const [categories, setCategories] = useState([]);
  const [heroBanner, setHeroBanner] = useState('');

  useEffect(() => {
    let alive = true;
    fetchCategoriesTree()
      .then((tree) => alive && setCategories(Array.isArray(tree) ? tree : []))
      .catch(() => {});
    // An "About Section" banner uploaded in Admin → Banners replaces the main hero photo
    fetchBanners('ABOUT')
      .then((banners) => alive && setHeroBanner(banners?.[0]?.image || ''))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const about = useMemo(() => mergeAbout(aboutData), [aboutData]);

  const brand = text(storefront?.brandName) || 'ANR Hospital Garments';
  const features = Array.isArray(fabricData?.features) ? fabricData.features : [];
  const institutions = Array.isArray(instData?.institutions) ? instData.institutions : [];
  const tiers = Array.isArray(tierData?.tiers) ? tierData.tiers.filter((t) => Number(t?.minQty) > 0) : [];

  const phones = about.office.phone
    ? [about.office.phone]
    : Array.isArray(storefront?.phones)
    ? storefront.phones.filter(Boolean)
    : [];
  const email = about.office.email || text(storefront?.email);
  const addressLines = about.office.address.length
    ? about.office.address
    : text(storefront?.address)
    ? [text(storefront.address)]
    : [];
  const mapsUrl = about.office.mapsUrl || text(storefront?.googleMapsUrl);
  const hours = text(storefront?.workingHours);

  const whoParagraphs = about.who.text.split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
  const range = categories.slice(0, 6);

  const wrap = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';

  return (
    <Layout>
      <Breadcrumbs items={[{ label: 'About Us' }]} />

      {/* 1. Hero: what we make, for whom, where */}
      <section className="relative overflow-hidden bg-gradient-to-br from-white via-[#F8F9FE] to-[#EEF1FB] text-slate-900">
        {/* Subtle decorative background accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border-[24px] border-[#1A175A]/[0.06]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(26,23,90,0.05) 0%, rgba(26,23,90,0) 70%)' }}
        />

        <div className={`${wrap} relative py-12 sm:py-16 lg:py-20`}>
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
            {/* Left: Framed portrait photo with accent tab & dot grids */}
            <ScrollReveal direction="right" immediate className="relative mx-auto w-full max-w-md lg:col-span-5 lg:max-w-none">
              {/* Top-left & bottom-right dot grids */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-5 -top-5 hidden h-20 w-20 opacity-30 sm:block"
                style={{
                  backgroundImage: 'radial-gradient(#1A175A 1.5px, transparent 1.5px)',
                  backgroundSize: '10px 10px',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-5 -right-5 hidden h-20 w-20 opacity-30 sm:block"
                style={{
                  backgroundImage: 'radial-gradient(#1A175A 1.5px, transparent 1.5px)',
                  backgroundSize: '10px 10px',
                }}
              />

              <div className="relative pl-3 sm:pl-4">
                {/* Dark navy accent tab on the left edge */}
                <div
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 h-36 w-5 -translate-y-1/2 rounded-l-2xl bg-[#1A175A] shadow-md sm:h-44 sm:w-6"
                />
                {/* Offset thin outline frame */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-2 -top-2 bottom-2 left-5 rounded-3xl border border-[#1A175A]/15 sm:left-6"
                />
                <Photo
                  src={getImageUrl(about.hero.imageUrl || PHOTOS.heroMain)}
                  alt="Nurse wearing an ANR ceil blue scrub suit"
                  eager
                  className="relative aspect-[3/4] rounded-3xl border border-white/80 bg-white shadow-xl"
                />
              </div>
            </ScrollReveal>

            {/* Right: Eyebrow, Title, Description, CTAs & Highlight Card */}
            <div className="lg:col-span-7">
              <div className="flex items-center gap-3">
                <span className="h-[2px] w-7 rounded-full bg-[#1A175A]" aria-hidden="true" />
                <Eyebrow>{about.hero.eyebrow}</Eyebrow>
              </div>

              <AnimatedText
                as="h1"
                mode="words"
                immediate
                className="mt-4 block text-3xl font-bold leading-[1.14] tracking-tight text-[#1A175A] sm:text-4xl lg:text-[2.85rem]"
              >
                {about.hero.title}
              </AnimatedText>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                {about.hero.text}
              </p>

              {/* Rounded white card list for hero tags (keeping exact content) */}
              <div className="mt-7 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
                <dl className="divide-y divide-slate-100">
                  {about.hero.tags.map((tag, idx) => {
                    const TagIcon = idx === 0 ? Factory : idx === 1 ? Building2 : idx === 2 ? MapPin : Sparkles;
                    return (
                      <div
                        key={`${tag.title}-${idx}`}
                        className={`flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5 ${
                          idx === 0 ? 'bg-[#EEF1FB]/70' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                              idx === 0
                                ? 'bg-[#1A175A] text-white'
                                : 'bg-slate-100 text-[#1A175A]'
                            }`}
                          >
                            <TagIcon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <dt className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                              {tag.kicker}
                            </dt>
                            <dd className="text-sm font-bold text-[#1A175A] sm:text-base">
                              {tag.title}
                              {text(tag.foot) && (
                                <span className="ml-2 font-normal text-slate-600 text-xs sm:text-sm">
                                  — {tag.foot}
                                </span>
                              )}
                            </dd>
                          </div>
                        </div>
                        {/* <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /> */}
                      </div>
                    );
                  })}
                </dl>
              </div>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link
                  to="/products"
                  className={`${primaryBtn} bg-[#1A175A] text-white hover:bg-[#141247] focus-visible:ring-[#1A175A]`}
                >
                  Shop the range
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/bulk-order"
                  className={`${primaryBtn} border border-[#1A175A]/30 bg-white text-[#1A175A] hover:border-[#1A175A] hover:bg-[#1A175A]/5 focus-visible:ring-[#1A175A]`}
                >
                  Request a bulk quote
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Who we are and what we make */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#F7F8FC] via-white to-[#EEF1FA]">
        {/* Right-side diagonal dark navy accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-0 hidden h-full w-72 -skew-x-12 bg-[#1A175A] lg:block"
        />

        <div className={`${wrap} relative py-16 sm:py-20 lg:py-24`}>
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
            {/* Left: Eyebrow + line, Title, Paragraphs, 2-column What We Make card */}
            <div className="lg:col-span-7">
              <div className="flex items-center gap-3">
                <span className="h-[2px] w-8 rounded-full bg-[#1A175A]" aria-hidden="true" />
                <Eyebrow>{about.who.eyebrow}</Eyebrow>
              </div>

              <AnimatedText
                as="h2"
                mode="words"
                className="mt-3 block text-2xl font-bold tracking-tight text-[#1A175A] sm:text-4xl"
              >
                {about.who.title}
              </AnimatedText>

              <div className="mt-4 max-w-2xl space-y-3.5 text-base leading-relaxed text-slate-600">
                {whoParagraphs.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>

              {/* What We Make dark-header 2-column card */}
              <ScrollReveal direction="zoom-in" delay={80} className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md">
                <div className="flex items-center gap-3 bg-[#1A175A] px-5 py-3 text-white">
                  <Shirt className="h-5 w-5 shrink-0 text-blue-200" aria-hidden="true" />
                  <span className="text-xs font-bold uppercase tracking-[0.16em] sm:text-sm">
                    {about.who.whatWeMakeTitle}
                  </span>
                  <span className="h-px flex-1 bg-white/20" aria-hidden="true" />
                </div>

                <ul className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0">
                  {(about.who.whatWeMakeItems?.length > 0
                    ? about.who.whatWeMakeItems
                    : range.length > 0
                      ? range
                      : FALLBACK_RANGE.map((name) => ({ name, href: '/products' }))
                  ).map((cat, idx) => (
                    <li
                      key={cat.id || cat.slug || `${cat.name}-${idx}`}
                      className={`border-slate-100 ${idx % 2 === 0 ? 'sm:border-r' : ''} ${
                        idx >= 2 ? 'sm:border-t' : ''
                      }`}
                    >
                      <Link
                        to={cat.href || '/products'}
                        className="group flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-[#EEF1FB]/60 hover:text-[#1A175A] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1A175A]"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1A175A]/10 text-[#1A175A] transition-colors group-hover:bg-[#1A175A] group-hover:text-white">
                            <Shirt className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <span className="truncate">{cat.name}</span>
                        </span>
                        <ChevronRight
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#1A175A]"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </ScrollReveal>
            </div>

            {/* Right: Tilted framed portrait + overlapping rack inset + medical cross/dot accents */}
            <div className="relative mx-auto w-full max-w-md lg:col-span-5 lg:max-w-none">
              {/* Dot grid + cross accents */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-8 top-4 hidden h-16 w-16 opacity-35 sm:block"
                style={{
                  backgroundImage: 'radial-gradient(#1A175A 2px, transparent 2px)',
                  backgroundSize: '12px 12px',
                }}
              />
              <Plus
                aria-hidden="true"
                className="pointer-events-none absolute -left-10 top-28 hidden h-7 w-7 stroke-[3] text-[#1A175A]/35 sm:block"
              />
              <Plus
                aria-hidden="true"
                className="pointer-events-none absolute -right-4 top-4 hidden h-8 w-8 stroke-[3] text-white/40 sm:block"
              />

              <div className="relative mx-4 sm:mx-6">
                {/* Main tilted photo */}
                <div className="rotate-2 rounded-3xl border-4 border-white bg-white shadow-2xl">
                  <Photo
                    src={getImageUrl(about.who.imageUrl || PHOTOS.who)}
                    alt="ANR navy blue scrub suit worn on a hospital shift"
                    className="aspect-[4/5] rounded-[1.25rem]"
                  />
                </div>

                {/* Smaller tilted overlapping inset photo at bottom-left */}
                <div className="absolute -bottom-5 -left-6 w-36 -rotate-3 rounded-2xl border-4 border-white bg-white shadow-xl sm:w-44">
                  <Photo
                    src={getImageUrl(about.who.insetImageUrl || PHOTOS.whoInset)}
                    alt="ANR hospital scrubs on rack"
                    className="aspect-[4/3] rounded-xl"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom dynamic-pillar trust strip */}
          <div
            className={`mt-14 grid grid-cols-1 divide-y divide-slate-200 rounded-2xl border border-slate-200/80 bg-white px-4 py-2 shadow-sm sm:divide-y-0 lg:divide-x ${
              about.who.pillars.length === 1
                ? 'lg:grid-cols-1'
                : about.who.pillars.length === 2
                  ? 'sm:grid-cols-2 lg:grid-cols-2'
                  : about.who.pillars.length === 3
                    ? 'sm:grid-cols-3 lg:grid-cols-3'
                    : 'sm:grid-cols-2 lg:grid-cols-4'
            }`}
          >
            {about.who.pillars.map((item, idx) => {
              const PILLAR_ICONS = {
                shield: ShieldCheck,
                scissors: Scissors,
                truck: Truck,
                heart: HeartPulse,
                sparkles: Sparkles,
                check: Check,
                target: Target,
                clock: Clock,
              };
              const Icon = PILLAR_ICONS[item.icon] || ShieldCheck;
              return (
                <div key={`${item.title}-${idx}`} className="flex items-center gap-3.5 px-4 py-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1A175A]/10 text-[#1A175A]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1A175A]">{item.title}</p>
                    <p className="text-xs text-slate-500">{item.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Fabric */}
      <section className="relative overflow-hidden border-y border-slate-200 bg-white text-slate-900">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(26,23,90,0.05) 0%, rgba(26,23,90,0) 70%)' }}
        />

        <div className={`${wrap} relative py-16 sm:py-20 lg:py-24`}>
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
            {/* Left: Pill eyebrow, Title, Description & Fabric chips */}
            <div className="lg:col-span-5">
              <span className="inline-flex items-center rounded-md bg-[#1A175A] px-3.5 py-1 text-xs font-bold uppercase tracking-[0.18em] text-white">
                {about.fabrics.eyebrow}
              </span>

              <AnimatedText
                as="h2"
                mode="words"
                className="mt-4 block text-xl font-bold leading-snug tracking-tight text-[#1A175A] sm:text-2xl"
              >
                {about.fabrics.title}
              </AnimatedText>

              <p className="mt-4 text-base leading-relaxed text-slate-600">
                {about.fabrics.text}
              </p>

              <ul className="mt-6 flex flex-wrap gap-2">
                {about.fabrics.list.map((fabric) => (
                  <li
                    key={fabric}
                    className="rounded-full border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-800 sm:text-sm"
                  >
                    {fabric}
                  </li>
                ))}
              </ul>
            </div>

            {/* Right: 4 stacked numbered pillar cards */}
            {features.length > 0 && (
              <ul className="space-y-4 lg:col-span-7 lg:pl-4">
                {features.map((feat, idx) => {
                  const cardTones = [
                    'bg-[#221F6A]/90 border-white/10',
                    'bg-[#2A277C]/90 border-white/15',
                    'bg-[#333092]/90 border-white/20',
                    'bg-[#3D3AA8]/90 border-white/25',
                  ];
                  const num = String(idx + 1).padStart(2, '0');
                  return (
                    <li
                      key={feat.title || idx}
                      className={`relative flex flex-col gap-3 rounded-2xl border p-5 shadow-lg transition-transform duration-200 hover:-translate-y-0.5 sm:flex-row sm:items-center sm:gap-5 sm:py-5 sm:pl-9 sm:pr-6 ${
                        cardTones[idx % cardTones.length]
                      }`}
                    >
                      {/* Numbered circle badge */}
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-300 text-sm font-bold text-[#141247] shadow-md sm:absolute sm:-left-5 sm:top-1/2 sm:-translate-y-1/2">
                        {num}
                      </span>

                      {/* Left sub-column: Title + optional badge/metric */}
                      <div className="sm:w-[38%] sm:shrink-0">
                        <h3 className="text-base font-bold leading-snug tracking-tight text-white sm:text-lg">
                          {feat.title}
                        </h3>
                        {text(feat.metric) && (
                          <p className="mt-1 text-xs font-medium text-blue-200/85">
                            {text(feat.metric)}
                          </p>
                        )}
                      </div>

                      {/* Right sub-column: Description with vertical divider */}
                      <p className="flex-1 text-sm leading-relaxed text-blue-100/90 sm:border-l sm:border-white/20 sm:pl-5">
                        {feat.description || feat.desc}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* 4. Mission and values */}
      <section className="relative overflow-hidden border-t border-slate-200 bg-white text-slate-900">
        <div className={`${wrap} py-16 sm:py-20 lg:py-24`}>
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left vertical title + middle stacked mission & values rows */}
            <div className="flex flex-col gap-8 lg:col-span-7 lg:flex-row lg:items-center lg:gap-10">
              {/* Vertical Title */}
              <div className="flex items-center gap-4 lg:shrink-0">
                <h2 className="text-3xl font-extrabold tracking-tight text-[#1A175A] sm:text-4xl lg:[writing-mode:vertical-rl] lg:rotate-180 lg:text-5xl">
                  {about.missionTitle}
                </h2>
                <div className="hidden h-64 w-px bg-slate-200 lg:block" aria-hidden="true" />
              </div>

              {/* Stacked Mission & Values rows with circular icon badges */}
              <ScrollReveal staggerChildren staggerMs={80} className="flex-1 space-y-8">
                {/* Row 1: Our Mission */}
                <div className="flex items-start gap-5">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-slate-100 bg-white text-[#1A175A] shadow-md ring-4 ring-[#1A175A]/5">
                    <Target className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-[#1A175A]">{about.missionTitle}</h3>
                    <p className="mt-1.5 text-base leading-relaxed text-slate-600">
                      <Emphasised value={about.mission} className="font-semibold text-[#1A175A]" />
                    </p>
                  </div>
                </div>

                {/* Row 2: What We Stand For (Values) */}
                <div className="flex items-start gap-5">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-slate-100 bg-white text-[#1A175A] shadow-md ring-4 ring-[#1A175A]/5">
                    <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-bold text-[#1A175A]">{about.valuesTitle}</h3>
                    <ul className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
                      {about.values.map((value) => (
                        <li key={value} className="flex items-start gap-2.5 text-sm font-medium text-slate-700">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1A175A] text-white">
                            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                          </span>
                          <span>{value}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </ScrollReveal>
            </div>

            {/* Right: Diamond mosaic photo collage */}
            <ScrollReveal direction="zoom-out" delay={80} className="flex items-center justify-center py-6 lg:col-span-5">
              <div className="relative grid h-60 w-60 max-w-full grid-cols-2 gap-3.5 rotate-45 sm:h-80 sm:w-80 sm:gap-5">
                {/* Diamond 1: Main Mission Image */}
                <div className="overflow-hidden rounded-2xl border-2 border-white bg-white shadow-lg">
                  <img
                    src={about.missionImages.main ? getImageUrl(about.missionImages.main) : getImageUrl(PHOTOS.missionMain)}
                    alt="ANR tie-back patient gown in ceil blue"
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full -rotate-45 scale-[1.25] object-contain object-center"
                  />
                </div>

                {/* Diamond 2: Aprons / ANR Care Image */}
                <div className="overflow-hidden rounded-2xl border-2 border-white bg-white shadow-lg">
                  <img
                    src={getImageUrl(about.missionImages?.anrCare || '/uploads/products/77e26a5d-c13d-4416-a342-85e760820aa7.png')}
                    alt="ANR medical consultation apron"
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full -rotate-45 scale-[1.25] object-contain object-center"
                  />
                </div>

                {/* Diamond 3: Underscrubs / In-House Image */}
                <div className="overflow-hidden rounded-2xl border-2 border-white bg-[#EEF1FB] shadow-lg">
                  <img
                    src={getImageUrl(about.missionImages?.inHouse || '/uploads/products/g27mnsxe1jbdzoqpxxmj.png')}
                    alt="ANR athletic fit underscrub"
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full -rotate-45 scale-150 object-cover object-top"
                  />
                </div>

                {/* Diamond 4: Accent Mission Image */}
                <div className="overflow-hidden rounded-2xl border-2 border-white bg-[#EEF1FB] shadow-lg">
                  <img
                    src={about.missionImages.accent ? getImageUrl(about.missionImages.accent) : PHOTOS.missionAccent}
                    alt="ANR multi-pocket cargo scrub set"
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full -rotate-45 scale-150 object-cover object-top"
                  />
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 5. Buying for an institution */}
      <section className="relative overflow-hidden border-t border-slate-200 bg-gradient-to-br from-[#F4F6FC] via-white to-[#EEF1FB]">
        <div className={`${wrap} py-16 sm:py-20 lg:py-24`}>
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left Dark Navy Sidebar Card */}
            <ScrollReveal direction="right" className="relative flex flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-[#1A175A] to-[#141247] p-7 text-white shadow-xl sm:p-9 lg:col-span-4">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full border border-dashed border-white/20"
              />
              <div className="relative">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">
                  {about.bulkSection.eyebrow}
                </p>
                <span className="mt-3 block h-[1.5px] w-10 bg-white/35" aria-hidden="true" />

                <h2 className="mt-5 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
                  {about.bulkSection.titleLine1}{' '}
                  <span className="block text-sky-300">{about.bulkSection.titleLine2}</span>
                </h2>

                <p className="mt-4 text-sm leading-relaxed text-blue-100/90 sm:text-base">
                  {about.bulkSection.text}
                </p>
              </div>

              <div className="relative mt-8">
                <Link
                  to={about.bulkSection.to}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/40 px-6 text-sm font-semibold text-white transition-colors hover:border-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A175A]"
                >
                  {about.bulkSection.button}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </ScrollReveal>

            {/* Right Top: 3-Step Horizontal Timeline */}
            <div className="flex flex-col justify-center lg:col-span-8">
              <div className="relative">
                {/* Connecting horizontal line behind step numbers on desktop */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[16%] right-[16%] top-4 hidden h-[2px] bg-slate-200 md:block"
                />

                <ScrollReveal as="ol" staggerChildren staggerMs={80} className="relative grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-6">
                  {about.bulkSection.steps.map((step, idx) => (
                    <li key={step.title} className="flex flex-col items-center text-center">
                      {/* Number Circle */}
                      <span className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#1A175A] text-sm font-bold text-white shadow-sm ring-4 ring-[#F7F9FE]">
                        {idx + 1}
                      </span>

                      {/* Icon Circle */}
                      <span className="mt-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#1A175A]/10 text-[#1A175A]">
                        <step.icon className="h-7 w-7" aria-hidden="true" />
                      </span>

                      <span className="mt-3 text-xs font-bold uppercase tracking-wider text-blue-700">
                        Step {idx + 1}
                      </span>
                      <h3 className="mt-1 text-base font-bold tracking-tight text-[#1A175A]">{step.title}</h3>
                      <span className="mt-2 block h-[1.5px] w-8 bg-[#1A175A]/20" aria-hidden="true" />
                      <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{step.text}</p>
                    </li>
                  ))}
                </ScrollReveal>
              </div>
            </div>
          </div>

          {/* Bottom White Card: Bulk Pricing + Who We Supply */}
          {(tiers.length > 0 || institutions.length > 0) && (
            <div className="mt-10 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md sm:p-8">
              <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
                {tiers.length > 0 && (
                  <div className={institutions.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'}>
                    <div className="flex items-center gap-3">
                      <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
                      <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-[#1A175A]">Bulk pricing</h3>
                      <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
                    </div>

                    <dl className="mt-6 grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                      {tiers.map((tier) => (
                        <div key={tier.id || tier.minQty} className="py-4 text-center sm:px-3 sm:py-2">
                          <dt className="text-xs font-semibold text-slate-700">
                            {tier.maxQty ? `${tier.minQty} to ${tier.maxQty} garments` : `${tier.minQty} garments or more`}
                          </dt>
                          <dd className="mt-1.5 text-3xl font-extrabold tracking-tight text-[#1A175A] tabular-nums">
                            {Number(tier.discountPercent) > 0 ? (
                              <>
                                {Number(tier.discountPercent)}
                                <span className="text-xl font-bold">% off</span>
                              </>
                            ) : (
                              <span className="text-base font-semibold">Standard price</span>
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                {institutions.length > 0 && (
                  <div
                    className={`${
                      tiers.length > 0 ? 'lg:col-span-6 lg:border-l lg:border-slate-200 lg:pl-8' : 'lg:col-span-12'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
                      <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-[#1A175A]">Who we supply</h3>
                      <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
                    </div>

                    <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {institutions.map((inst, idx) => {
                        const instIcons = [Building2, GraduationCap, FlaskConical, HeartPulse];
                        const InstIcon = instIcons[idx % instIcons.length];
                        return (
                          <li
                            key={inst.name || idx}
                            className="flex items-center gap-3 rounded-xl border border-slate-200/90 bg-slate-50/50 px-3.5 py-3"
                          >
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1A175A]/10 text-[#1A175A]">
                              <InstIcon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-slate-900 sm:text-sm">{inst.name}</p>
                              {text(inst.category) && (
                                <p className="truncate text-[11px] text-slate-500">{inst.category}</p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 6. Contact and office */}
      <section className="relative overflow-hidden border-t border-slate-200 bg-gradient-to-br from-white via-[#F6F8FD] to-[#E9EFFB]">
        {/* Bottom-right dark navy angled accent with subtle stitch line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 hidden h-72 w-96 -rotate-12 rounded-tl-[4rem] bg-[#1A175A] lg:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -right-20 hidden h-72 w-96 -rotate-12 rounded-tl-[4rem] border-t border-dashed border-white/25 lg:block"
        />

        <div className={`${wrap} relative py-16 sm:py-20 lg:py-24`}>
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
            {/* Left: Eyebrow, Title, Description & Pill Buttons */}
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-3">
                <span className="h-[1.5px] w-8 bg-[#1A175A]/45" aria-hidden="true" />
                <Eyebrow>{about.contact.eyebrow}</Eyebrow>
                <span className="h-[1.5px] w-8 bg-[#1A175A]/45" aria-hidden="true" />
              </div>

              <h2 className="mt-4 text-3xl font-extrabold leading-[1.12] tracking-tight text-[#1A175A] sm:text-5xl">
                {(() => {
                  const words = String(about.contact.title || '').trim().split(/\s+/);
                  if (words.length <= 2) return about.contact.title;
                  const head = words.slice(0, -2).join(' ');
                  const tail = words.slice(-2).join(' ');
                  return (
                    <>
                      {head}{' '}
                      <span className="text-blue-700">{tail}</span>
                    </>
                  );
                })()}
              </h2>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">{about.contact.text}</p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  to={about.contact.to}
                  className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full bg-[#1A175A] px-7 text-sm font-semibold text-white shadow-md transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#141247] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] focus-visible:ring-offset-2"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {about.contact.button}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/products"
                  className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full border border-[#1A175A]/30 bg-white px-7 text-sm font-semibold text-[#1A175A] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#1A175A] hover:bg-[#1A175A]/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] focus-visible:ring-offset-2"
                >
                  <Shirt className="h-4 w-4" aria-hidden="true" />
                  Browse the range
                </Link>
              </div>
            </div>

            {/* Right: Floating-tab White Office Card */}
            <ScrollReveal direction="zoom-in" delay={80} className="relative pt-4 lg:col-span-5">
              {/* Dot grid accent above card */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-6 left-4 hidden h-16 w-16 opacity-35 sm:block"
                style={{
                  backgroundImage: 'radial-gradient(#1A175A 2px, transparent 2px)',
                  backgroundSize: '12px 12px',
                }}
              />

              <address className="relative rounded-3xl border border-slate-200/90 bg-white p-6 pt-9 not-italic shadow-xl sm:p-7 sm:pt-10">
                {/* Floating dark navy header pill */}
                <h3 className="absolute -top-4 left-6 inline-flex items-center gap-2 rounded-full bg-[#1A175A] px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-white shadow-md">
                  <Building2 className="h-4 w-4 text-blue-200" aria-hidden="true" />
                  {about.office.label}
                </h3>

                <ul className="divide-y divide-slate-100 text-sm text-slate-800 sm:text-base">
                  {addressLines.length > 0 && (
                    <li className="flex items-start gap-4 pb-5">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1A175A]/10 text-[#1A175A]">
                        <MapPin className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <span className="block font-bold text-[#1A175A]">{brand}</span>
                        {addressLines.map((line) => (
                          <span key={line} className="block text-sm leading-relaxed text-slate-600">
                            {line}
                          </span>
                        ))}
                        {mapsUrl && (
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2.5 inline-flex min-h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1 text-xs font-semibold text-[#1A175A] transition-colors hover:border-[#1A175A] hover:bg-[#EEF1FB]"
                          >
                            Open in Google Maps
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </li>
                  )}

                  {phones.map((phone) => (
                    <li key={phone}>
                      <a
                        href={`tel:${String(phone).replace(/[^\d+]/g, '')}`}
                        className="flex items-center gap-4 py-3.5 font-semibold text-slate-900 transition-colors hover:text-[#1A175A]"
                      >
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1A175A]/10 text-[#1A175A]">
                          <Phone className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span>{phone}</span>
                      </a>
                    </li>
                  ))}

                  {email && (
                    <li>
                      <a
                        href={`mailto:${email}`}
                        className="flex items-center gap-4 break-all py-3.5 font-semibold text-slate-900 transition-colors hover:text-[#1A175A]"
                      >
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1A175A]/10 text-[#1A175A]">
                          <Mail className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span>{email}</span>
                      </a>
                    </li>
                  )}

                  {hours && (
                    <li className="flex items-center gap-4 pt-3.5 text-slate-700">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1A175A]/10 text-[#1A175A]">
                        <Clock className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="text-sm font-medium sm:text-base">{hours}</span>
                    </li>
                  )}
                </ul>
              </address>
            </ScrollReveal>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default AboutPage;
