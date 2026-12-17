import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Clock, Sparkles } from 'lucide-react';
import { fetchBanners, sizedImage } from '../services/api';
import { AnimatedText, ScrollReveal } from './MotionPrimitives';

const getTimeLeft = (targetMs, nowMs) => {
  if (!targetMs || Number.isNaN(targetMs)) return null;
  const diff = targetMs - nowMs;
  if (diff <= 0) return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { expired: false, days, hours, minutes, seconds };
};

const pad2 = (n) => String(n).padStart(2, '0');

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

const CountdownOfferBanner = () => {
  const [banners, setBanners] = useState([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [failedImages, setFailedImages] = useState({});

  useEffect(() => {
    let alive = true;
    fetchBanners('COUNTDOWN')
      .then((list) => {
        if (!alive) return;
        setBanners(Array.isArray(list) ? list : []);
        setActiveIdx(0);
      })
      .catch(() => {
        if (alive) setBanners([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  const liveBanners = useMemo(() => {
    return banners.filter((b) => {
      if (!b.countdown) return true;
      const target = new Date(b.countdown).getTime();
      return !Number.isNaN(target) && target > nowMs;
    });
  }, [banners, nowMs]);

  const hasTimer = useMemo(
    () => liveBanners.some((b) => Boolean(b.countdown)),
    [liveBanners]
  );

  useEffect(() => {
    if (!hasTimer) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasTimer]);

  if (liveBanners.length === 0) return null;

  const safeIdx = activeIdx < liveBanners.length ? activeIdx : 0;
  const offer = liveBanners[safeIdx];
  const targetMs = offer.countdown ? new Date(offer.countdown).getTime() : null;
  const timeLeft = targetMs ? getTimeLeft(targetMs, nowMs) : null;
  const imgFailed = Boolean(failedImages[offer.id]);

  const ctaHref = offer.ctaLink && offer.ctaLink !== '#' ? offer.ctaLink : '/products';
  const isExternal = /^https?:\/\//i.test(ctaHref);
  const ctaLabel = offer.ctaText || 'Shop Offer';

  const CtaWrapper = isExternal ? 'a' : Link;
  const ctaProps = isExternal
    ? { href: ctaHref, target: '_blank', rel: 'noopener noreferrer' }
    : { to: ctaHref };

  return (
    <section
      id="special-offer"
      aria-label="Special Offer"
      className="relative overflow-hidden py-10 sm:py-12 bg-gradient-to-br from-[#F4F8FF] via-[#EBF2FC] to-[#E0ECFA] border-y border-slate-200/80"
    >
      {/* Background Shades & Abstract Waves matching FaqShippingPerks (radial gradients, zero blur cost) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -top-24 -left-24 h-80 w-80 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.8) 0%, rgba(255,255,255,0) 70%)' }}
        />
        <div
          className="absolute -bottom-24 right-10 h-80 w-80 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(191,219,254,0.45) 0%, rgba(191,219,254,0) 70%)' }}
        />
        <DotGrid className="hidden lg:block absolute top-10 left-10 text-[#1A175A]/15" />
        <DotGrid className="hidden lg:block absolute bottom-10 right-12 text-[#1A175A]/15" />
      </div>

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <ScrollReveal direction="zoom-in">
          <div className="relative overflow-hidden rounded-3xl bg-white/95 border border-slate-200/80 shadow-xl shadow-[#1A175A]/10">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              {/* Left 7 Cols: Offer Details & Countdown */}
              <div className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-10 lg:p-12">
                {offer.badge && (
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200/80 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#1A175A] mb-4">
                    <Sparkles className="h-3.5 w-3.5 text-[#1A175A]" />
                    {offer.badge}
                  </span>
                )}

                {offer.title && (
                  <AnimatedText
                    as="h2"
                    className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#1A175A] leading-tight"
                  >
                    {offer.title}
                  </AnimatedText>
                )}

                <div className="mt-3 h-[3px] w-12 rounded-full bg-[#1A175A]" />

                {(offer.subtitle || offer.description) && (
                  <p className="mt-4 text-sm sm:text-base text-slate-600 max-w-lg leading-relaxed">
                    {offer.subtitle || offer.description}
                  </p>
                )}

                {/* Countdown Timer */}
                {timeLeft && !timeLeft.expired && (
                  <div className="mt-6">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                      <Clock className="h-3.5 w-3.5 text-[#1A175A]" aria-hidden="true" />
                      <span>Offer Ends In</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                      {[
                        { label: 'Days', value: pad2(timeLeft.days) },
                        { label: 'Hours', value: pad2(timeLeft.hours) },
                        { label: 'Mins', value: pad2(timeLeft.minutes) },
                        { label: 'Secs', value: pad2(timeLeft.seconds) },
                      ].map((unit) => (
                        <div
                          key={unit.label}
                          className="min-w-[62px] sm:min-w-[70px] rounded-xl bg-[#F4F8FF] border border-blue-200/80 px-3 py-2.5 text-center shadow-2xs"
                        >
                          <div className="text-xl sm:text-2xl font-black tabular-nums leading-none text-[#1A175A]">
                            {unit.value}
                          </div>
                          <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            {unit.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* CTA & Multi-Offer Controls */}
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <CtaWrapper
                    {...ctaProps}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#1A175A] px-6 py-3 text-sm font-bold text-white shadow-md shadow-[#1A175A]/20 hover:bg-[#282479] transition-all active:scale-[0.98]"
                  >
                    <span>{ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" />
                  </CtaWrapper>

                  {liveBanners.length > 1 && (
                    <div className="inline-flex items-center gap-1.5 ml-auto sm:ml-2">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveIdx((prev) => (prev - 1 + liveBanners.length) % liveBanners.length)
                        }
                        aria-label="Previous offer"
                        className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-[#1A175A] hover:text-[#1A175A] transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveIdx((prev) => (prev + 1) % liveBanners.length)}
                        aria-label="Next offer"
                        className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-[#1A175A] hover:text-[#1A175A] transition-colors cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Right 5 Cols: Showcase Visual with Flowing Navy Wave & Shades */}
              <div className="lg:col-span-5 relative min-h-[260px] sm:min-h-[320px] flex items-center justify-center bg-gradient-to-br from-[#EEF4FF] via-[#E4EEFC] to-[#D9E7FA] p-6 sm:p-8 overflow-hidden border-t lg:border-t-0 lg:border-l border-slate-200/70">
                {/* Flowing navy wave accent */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 260 360"
                  fill="none"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute top-0 right-0 h-full w-44 sm:w-52 text-[#11164B]"
                >
                  <path
                    d="M260,0 L260,360 L75,360 C150,275 180,190 120,105 C85,55 110,18 155,0 Z"
                    fill="currentColor"
                    fillOpacity="0.92"
                  />
                  <path
                    d="M245,40 C175,115 160,225 225,320"
                    stroke="rgba(255,255,255,0.45)"
                    strokeWidth="2"
                  />
                </svg>

                <DotGrid className="hidden sm:block absolute bottom-4 left-4 text-[#1A175A]/15" />

                {offer.image && !imgFailed && (
                  <CtaWrapper
                    {...ctaProps}
                    className="relative z-10 w-full max-w-[300px] sm:max-w-[330px] aspect-square rounded-2xl bg-white p-4 shadow-xl shadow-[#1A175A]/15 ring-1 ring-slate-900/5 transition-transform duration-300 hover:scale-[1.03]"
                  >
                    <img
                      src={sizedImage(offer.image, 720)}
                      alt={offer.title || 'Special Offer'}
                      loading="lazy"
                      decoding="async"
                      onError={() => setFailedImages((prev) => ({ ...prev, [offer.id]: true }))}
                      className="h-full w-full object-contain object-center"
                    />
                  </CtaWrapper>
                )}
              </div>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
};

export default CountdownOfferBanner;
