import React, { useState } from 'react';
import useStorefrontSetting from '../hooks/useStorefrontSetting';
import {
  Truck,
  RotateCcw,
  ShieldCheck,
  HelpCircle,
  ChevronDown,
  Award,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { AnimatedText, ScrollReveal } from './MotionPrimitives';

const PERK_ICONS = [Truck, Award, ShieldCheck, RotateCcw];

const DotGrid = ({ className = '' }) => (
  <svg
    className={`pointer-events-none ${className}`}
    width="76"
    height="56"
    viewBox="0 0 76 56"
    fill="currentColor"
    aria-hidden="true"
  >
    {[0, 1, 2, 3].map((row) =>
      [0, 1, 2, 3, 4].map((col) => (
        <circle key={`${row}-${col}`} cx={4 + col * 17} cy={4 + row * 16} r="2.5" />
      ))
    )}
  </svg>
);

const FaqShippingPerks = () => {
  const [openIndex, setOpenIndex] = useState(0);
  const { data, loading, error, reload } = useStorefrontSetting('faqs');

  const perks = Array.isArray(data?.shippingPerks) ? data.shippingPerks : [];
  const faqItems = Array.isArray(data?.items) ? data.items : [];

  const toggleFaq = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <section
      id="faq"
      className="relative overflow-x-clip py-10 sm:py-12 bg-gradient-to-br from-[#F4F8FF] via-[#EBF2FC] to-[#E0ECFA] border-b border-slate-200/80 font-sans"
    >
      {/* Organic Background Waves & Dot Matrices (soft radial gradients instead of heavy blur-3xl) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -top-24 -left-24 w-96 h-96 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0) 70%)' }}
        />
        <div
          className="absolute top-12 right-0 w-[420px] h-[420px] rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(191,219,254,0.35) 0%, rgba(191,219,254,0) 70%)' }}
        />

        {/* Right-side flowing navy wave */}
        <svg
          className="hidden md:block absolute top-0 right-0 h-[440px] w-[320px] text-[#11164B]"
          viewBox="0 0 320 440"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            d="M320,0 L320,440 C220,390 190,290 250,190 C285,130 260,55 180,0 Z"
            fill="currentColor"
            fillOpacity="0.92"
          />
          <path
            d="M320,70 C245,130 225,250 295,350"
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="2.5"
          />
        </svg>

        <DotGrid className="hidden lg:block absolute top-24 left-12 text-[#1A175A]/15" />
        <DotGrid className="hidden lg:block absolute top-16 right-44 text-[#11164B]/70" />
      </div>

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {/* TOP SECTION: 4 Centered Guarantee / Perk Cards */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="skeleton-bone-soft p-6 rounded-3xl border border-slate-200/80 h-44"
              />
            ))}
          </div>
        ) : perks.length > 0 ? (
          <ScrollReveal
            staggerChildren
            staggerMs={75}
            triggerKey={perks.length}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6 items-stretch"
          >
            {perks.map((perk, idx) => {
              const Icon = PERK_ICONS[idx % PERK_ICONS.length];
              return (
                <div
                  key={perk.title || idx}
                  data-lift
                  className="h-full bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-brand hover:border-[#1A175A]/30 transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] flex flex-col items-center text-center"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#11164B] text-white flex items-center justify-center shadow-md mb-4 shrink-0">
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                  <h4 className="text-sm sm:text-base font-extrabold text-[#1A175A] leading-snug">
                    {perk.title}
                  </h4>
                  <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
                    {perk.description || perk.desc}
                  </p>
                </div>
              );
            })}
          </ScrollReveal>
        ) : null}

        {/* BOTTOM SECTION: Elevated Rounded Wave FAQ Stage */}
        <div className="relative rounded-[2rem] sm:rounded-[2.5rem] bg-white border border-white shadow-brand-lg overflow-hidden px-5 sm:px-10 lg:px-14 py-8 sm:py-10">
          {/* Bottom Corner Flowing Navy Waves inside FAQ card */}
          <svg
            className="pointer-events-none absolute bottom-0 left-0 w-48 sm:w-64 h-24 text-[#11164B]"
            viewBox="0 0 260 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M0,100 L0,25 C80,35 160,85 260,100 Z" fill="currentColor" />
          </svg>
          <svg
            className="pointer-events-none absolute bottom-0 right-0 w-48 sm:w-72 h-28 text-[#11164B]"
            viewBox="0 0 280 110"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M280,110 L280,15 C195,30 135,85 20,110 Z" fill="currentColor" />
          </svg>

          <DotGrid className="hidden lg:block absolute bottom-24 right-10 text-[#1A175A]/15" />

          {/* Centered FAQ Header */}
          <div className="relative text-center max-w-2xl mx-auto mb-10">
            <ScrollReveal direction="pop" className="inline-block">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-blue-50 text-[#1A175A] border border-blue-100 text-[11px] font-extrabold uppercase tracking-wider mb-3">
                <HelpCircle className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>{data?.eyebrow || 'Healthcare Procurement & Support'}</span>
              </div>
            </ScrollReveal>

            <div className="flex items-center justify-center gap-4">
              <span className="hidden sm:block h-[1.5px] w-14 bg-gradient-to-r from-transparent to-[#1A175A]/35 rounded-full" />
              <AnimatedText
                as="h2"
                triggerKey={data?.title || 'default'}
                className="text-2xl sm:text-3xl md:text-4xl font-black text-[#1A175A] tracking-tight block"
              >
                {data?.title || 'Frequently Asked Questions'}
              </AnimatedText>
              <span className="hidden sm:block h-[1.5px] w-14 bg-gradient-to-l from-transparent to-[#1A175A]/35 rounded-full" />
            </div>

            {data?.subtitle && (
              <AnimatedText
                as="p"
                mode="words"
                delay={120}
                triggerKey={data.subtitle}
                className="text-slate-600 text-xs sm:text-sm mt-2"
              >
                {data.subtitle}
              </AnimatedText>
            )}
          </div>

          {/* Centered FAQ Accordion List */}
          <div className="relative max-w-3xl mx-auto">
              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-14 rounded-2xl border border-slate-200 skeleton-bone-soft"
                    />
                  ))}
                </div>
              ) : error ? (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center">
                  <AlertCircle className="w-7 h-7 text-red-500 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-red-700">{error}</p>
                  <button
                    type="button"
                    onClick={reload}
                    className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1A175A] text-white text-xs font-bold hover:bg-blue-900 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry FAQs
                  </button>
                </div>
              ) : faqItems.length === 0 ? (
                <div className="text-center py-8 text-sm text-slate-500">
                  No FAQs published at this moment.
                </div>
              ) : (
                <ScrollReveal
                  staggerChildren
                  staggerMs={55}
                  triggerKey={faqItems.length}
                  className="space-y-3"
                >
                  {faqItems.map((faq, index) => {
                    const isOpen = openIndex === index;
                    return (
                      <div
                        key={faq.q || index}
                        className={`rounded-2xl border overflow-hidden transition-[border-color,box-shadow] duration-300 bg-white ${
                          isOpen
                            ? 'border-[#1A175A]/30 shadow-md'
                            : 'border-slate-200/90 shadow-xs hover:border-[#1A175A]/25'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleFaq(index)}
                          aria-expanded={isOpen}
                          className="w-full px-4 sm:px-6 py-4 text-left flex items-center justify-between gap-4 bg-white hover:bg-slate-50/70 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                isOpen
                                  ? 'bg-[#11164B] text-white'
                                  : 'bg-[#EEF3FC] text-[#1A175A]'
                              }`}
                            >
                              <HelpCircle className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-xs sm:text-sm md:text-base font-bold text-[#1A175A]">
                              {faq.q}
                            </span>
                          </div>
                          <ChevronDown
                            className={`w-5 h-5 text-[#1A175A] shrink-0 transition-transform duration-200 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {isOpen && (
                          <div className="px-4 sm:px-6 pb-5 pt-2 pl-14 sm:pl-16 text-xs sm:text-sm text-slate-600 bg-white border-t border-slate-100 leading-relaxed">
                            {faq.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </ScrollReveal>
              )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default FaqShippingPerks;
