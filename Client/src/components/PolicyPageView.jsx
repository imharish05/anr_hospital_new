import React, { useMemo, useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  FileText,
  Truck,
  RotateCcw,
  Scale,
  Lock,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import Layout from './Layout';
import Breadcrumbs from './Breadcrumbs';
import useStorefrontSetting from '../hooks/useStorefrontSetting';
import { AnimatedText, ScrollReveal } from './MotionPrimitives';

const POLICY_NAV = [
  { key: 'policy_shipping', label: 'Shipping & Delivery', to: '/shipping-policy', icon: Truck },
  { key: 'policy_refund', label: 'Cancellation & Refund', to: '/cancellation-refund-policy', icon: RotateCcw },
  { key: 'policy_terms', label: 'Terms & Conditions', to: '/terms', icon: Scale },
  { key: 'policy_privacy', label: 'Privacy Policy', to: '/privacy-policy', icon: Lock },
];

const resolvePolicy = (remote, defaults) => {
  const r = remote && typeof remote === 'object' ? remote : {};
  const title = typeof r.title === 'string' && r.title.trim() ? r.title.trim() : defaults.title;
  const effectiveLine =
    typeof r.effectiveLine === 'string' && r.effectiveLine.trim()
      ? r.effectiveLine.trim()
      : defaults.effectiveLine || '';
  const content =
    typeof r.content === 'string' && r.content.trim() ? r.content : defaults.content;

  return { title, effectiveLine, content };
};

/**
 * Injects anchor IDs into <h1>/<h2> tags of the HTML content and extracts
 * a Table of Contents list so the sidebar updates automatically from rich text.
 */
const processPolicyHtml = (html) => {
  if (!html || typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return { processedHtml: html || '', headings: [] };
  }
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const nodes = doc.body.querySelectorAll('h1, h2');
    const headings = [];
    nodes.forEach((node, idx) => {
      const text = (node.textContent || '').trim();
      if (!text) return;
      const id = `policy-section-${idx}`;
      node.setAttribute('id', id);
      node.classList.add('scroll-mt-28');
      headings.push({ id, text });
    });
    return { processedHtml: doc.body.innerHTML, headings };
  } catch {
    return { processedHtml: html, headings: [] };
  }
};

const PolicyPageView = ({
  settingKey,
  defaults,
  breadcrumbLabel,
  actionLinks = [],
}) => {
  const { data: remotePolicy } = useStorefrontSetting(settingKey);
  const { pathname } = useLocation();
  const policy = resolvePolicy(remotePolicy, defaults);

  const { processedHtml, headings } = useMemo(
    () => processPolicyHtml(policy.content),
    [policy.content]
  );

  const [activeId, setActiveId] = useState(headings[0]?.id || '');

  useEffect(() => {
    setActiveId(headings[0]?.id || '');
  }, [headings]);

  useEffect(() => {
    if (headings.length === 0) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((e) => e.isIntersecting);
        if (visible?.target?.id) {
          setActiveId(visible.target.id);
        }
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: 0 }
    );
    headings.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [headings]);

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveId(id);
    }
  };

  return (
    <Layout>
      <Breadcrumbs items={[{ label: breadcrumbLabel }]} />

      {/* Deep Navy Editorial Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0C0A2E] via-[#1A175A] to-[#222B70] text-white">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute -top-28 -right-24 w-96 h-96 rounded-full" style={{ background: 'radial-gradient(circle, rgba(45,212,191,0.12) 0%, transparent 70%)' }} />
          <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full" style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.12) 0%, transparent 70%)' }} />
        </div>

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 sm:pt-14 sm:pb-20">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold uppercase tracking-widest text-teal-200 mb-4">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-300" />
            <span>ANR Hospital Garments • Store Policy</span>
          </div>

          <AnimatedText
            as="h1"
            mode="words"
            immediate
            className="text-3xl sm:text-4xl lg:text-[42px] font-serif font-bold tracking-tight text-white leading-tight block"
          >
            {policy.title}
          </AnimatedText>

          {policy.effectiveLine && (
            <div className="mt-3.5 inline-flex items-center gap-2 text-xs sm:text-sm text-blue-100/85 font-medium">
              <Calendar className="w-4 h-4 text-teal-300 shrink-0" />
              <span>{policy.effectiveLine}</span>
            </div>
          )}
        </div>
      </section>

      {/* Main Editorial Grid */}
      <section className="bg-[#F4F6FB] pb-16 min-h-[60vh] font-sans">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            {/* Sticky Left Rail */}
            <ScrollReveal as="aside" direction="up" immediate className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
              {/* Auto Table of Contents */}
              {headings.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
                  <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#1A175A] mb-3">
                    <FileText className="w-3.5 h-3.5 text-[#0D9488]" />
                    <span>On This Page</span>
                  </div>
                  <nav className="space-y-1">
                    {headings.map((h) => {
                      const isActive = activeId === h.id;
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => scrollToSection(h.id)}
                          className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs sm:text-[13px] transition-all ${
                            isActive
                              ? 'bg-[#1A175A] text-white font-semibold shadow-sm'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                          }`}
                        >
                          <span className="truncate">{h.text}</span>
                          <ChevronRight
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-teal-300' : 'text-slate-400'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </nav>
                </div>
              )}

              {/* Policy Directory Switcher */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-3">
                  All Store Policies
                </div>
                <div className="space-y-1.5">
                  {POLICY_NAV.map((item) => {
                    const Icon = item.icon;
                    const isCurrent = item.key === settingKey || pathname === item.to;
                    return (
                      <Link
                        key={item.key}
                        to={item.to}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-[13px] transition-colors ${
                          isCurrent
                            ? 'bg-teal-50 text-[#0D9488] font-bold border border-teal-200/70'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-[#1A175A] font-medium'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* Quick Actions */}
              {actionLinks.length > 0 && (
                <div className="rounded-2xl bg-gradient-to-br from-[#1A175A] to-[#282479] text-white p-5 shadow-brand space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-teal-300">
                    Quick Links
                  </div>
                  <p className="text-xs text-blue-100/85 leading-relaxed">
                    Need help with an order, bulk hospital inquiry, or dispatch update?
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {actionLinks.map((link, idx) => (
                      <Link
                        key={link.to}
                        to={link.to}
                        className={
                          idx === 0
                            ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-white text-xs font-bold transition-colors'
                            : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors'
                        }
                      >
                        {link.label}
                        {idx === 0 && <ArrowRight className="w-3.5 h-3.5" />}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </ScrollReveal>

            {/* Main Policy Document */}
            <ScrollReveal as="article" direction="up" delay={60} immediate className="lg:col-span-8 bg-white rounded-3xl border border-slate-200/80 shadow-brand p-6 sm:p-10">
              <div
                className="text-slate-700 text-sm sm:text-[15px] leading-relaxed
                  [&_h1]:text-xl [&_h1]:sm:text-2xl [&_h1]:font-bold [&_h1]:text-[#1A175A] [&_h1]:mt-8 [&_h1]:mb-3 [&_h1:first-child]:mt-0
                  [&_h2]:text-lg [&_h2]:sm:text-xl [&_h2]:font-bold [&_h2]:text-[#1A175A] [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:pl-3.5 [&_h2]:border-l-4 [&_h2]:border-[#0D9488] [&_h2:first-child]:mt-0
                  [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-slate-900 [&_h3]:mt-5 [&_h3]:mb-2
                  [&_p]:mb-3.5 [&_p:last-child]:mb-0
                  [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_ul]:mb-5 [&_ul]:marker:text-[#0D9488]
                  [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-2 [&_ol]:mb-5 [&_ol]:marker:text-[#1A175A] [&_ol]:marker:font-semibold
                  [&_li]:leading-relaxed
                  [&_strong]:font-semibold [&_strong]:text-slate-900
                  [&_a]:text-[#0284C7] [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-[#1A175A]"
                dangerouslySetInnerHTML={{ __html: processedHtml }}
              />
            </ScrollReveal>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default PolicyPageView;
