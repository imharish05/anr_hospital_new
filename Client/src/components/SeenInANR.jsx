import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Star,
  ShieldCheck,
  Quote,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AnimatedText, ScrollReveal } from './MotionPrimitives';
import useStorefrontSetting from '../hooks/useStorefrontSetting';

const STATIC_REVIEWS = [
  {
    id: 'anr-static-1',
    rating: 5,
    title: 'Built for 12-Hour OT Shifts',
    body: 'ANR Hospital Garments has supplied our surgical team for over four years. The breathable fabric and relaxed cut make a real difference during long operation theatre hours, with consistent stitching in every batch.',
    productName: 'ANR Classic Unisex 5-Pocket Scrub Suit',
    productHref: '/products/scrub-suits',
    reviewerName: 'Dr. Sandeep K.',
    role: 'Senior Consultant Surgeon · Bangalore',
    isVerifiedPurchase: true,
  },
  {
    id: 'anr-static-2',
    rating: 5,
    title: 'Tailored Fit & Zero Color Fade',
    body: 'The women’s contoured scrub fit and crisp computerized department embroidery look sharp on ward rounds. Even after repeated high-temperature hospital laundering, there is no shrinkage or color bleeding.',
    productName: 'Women’s Tailored Scrub Set & Lab Coat',
    productHref: '/products/aprons',
    reviewerName: 'Dr. Meenakshi S.',
    role: 'Chief Resident, OBGYN · Multi-Speciality Hospital',
    isVerifiedPurchase: true,
  },
  {
    id: 'anr-static-3',
    rating: 5,
    title: 'Reliable Direct Factory Supply',
    body: 'Sourcing directly from ANR’s Bangalore manufacturing unit ensures timely institutional dispatches and uniform fabric quality across departments—from soft patient gowns to durable ward pant and shirt sets.',
    productName: 'Patient Gowns & Ward Uniform Sets',
    productHref: '/products/patient-gown',
    reviewerName: 'Mr. Ramesh Babu',
    role: 'Materials & Procurement Head · Healthcare Network',
    isVerifiedPurchase: true,
  },
  {
    id: 'anr-static-4',
    rating: 5,
    title: 'Autoclave-Safe OT Linens & Scrubs',
    body: 'Our ICU and operation theatre nursing staff wear ANR garments daily. They hold their shape and colour even after 121°C autoclave sterilization cycles and commercial hospital washes.',
    productName: 'OT Sterile Scrubs & Surgical Gowns',
    productHref: '/products/scrub-suits',
    reviewerName: 'Sr. Kavitha Nair',
    role: 'OT Nursing Superintendent · Kochi',
    isVerifiedPurchase: true,
  },
  {
    id: 'anr-static-5',
    rating: 5,
    title: 'Crisp Crest & Name Embroidery',
    body: 'We ordered 60 customized doctor coats with our clinic crest and individual names. Every Tajima-stitched emblem was razor sharp, and delivery reached us right on schedule.',
    productName: 'Custom Embroidered Doctor Lab Coat',
    productHref: '/products/aprons',
    reviewerName: 'Dr. Arvind Menon',
    role: 'Medical Director · Dental & Maxillofacial Clinic',
    isVerifiedPurchase: true,
  },
];

const AUTO_SCROLL_INTERVAL = 4000;

const SeenInANR = () => {
  const { data: clinicianData } = useStorefrontSetting('clinician_reviews');
  const reviews =
    Array.isArray(clinicianData?.reviews) && clinicianData.reviews.length > 0
      ? clinicianData.reviews
      : STATIC_REVIEWS;
  const sectionBadge = clinicianData?.badge || 'Verified Clinician Feedback';
  const sectionTitle = clinicianData?.title || 'Seen in ANR Hospital Garments';
  const sectionSubtitle =
    clinicianData?.subtitle ||
    'Real feedback from doctors, surgeons, nurses, and healthcare teams wearing ANR clinical uniforms.';

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const total = reviews.length;
  const safeActive = total > 0 ? activeIndex % total : 0;

  const handleNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const handlePrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  useEffect(() => {
    if (isPaused || total <= 1) return undefined;
    const timer = setInterval(handleNext, AUTO_SCROLL_INTERVAL);
    return () => clearInterval(timer);
  }, [isPaused, total, handleNext]);

  const prevIndex = (safeActive - 1 + total) % total;
  const nextIndex = (safeActive + 1) % total;
  const visibleIndices =
    total === 1
      ? [{ index: 0, position: 'center' }]
      : total === 2
      ? [
          { index: safeActive, position: 'center' },
          { index: nextIndex, position: 'right' },
        ]
      : [
          { index: prevIndex, position: 'left' },
          { index: safeActive, position: 'center' },
          { index: nextIndex, position: 'right' },
        ];

  return (
    <section
      id="seen-in-anr"
      className="py-16 sm:py-20 bg-gradient-to-b from-[#F4F7FC] to-[#EEF3FB] border-b border-slate-200 overflow-x-clip"
    >
      <div className="w-full">
        {/* Full-width Editorial Backdrop */}
        <div
          className="relative bg-white/85 backdrop-blur-sm border-y border-slate-200/80 shadow-sm px-4 sm:px-8 lg:px-16 py-12 sm:py-16"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          {/* Decorative Giant Quote Mark Watermark */}
          <Quote
            className="hidden sm:block w-24 h-24 text-slate-200/70 absolute top-8 left-10 pointer-events-none select-none"
            aria-hidden="true"
          />

          {/* Section Header */}
          <div className="relative text-center max-w-3xl mx-auto mb-12 sm:mb-14">
            <ScrollReveal direction="pop" className="inline-block">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-blue-100/70 text-[#1A175A] text-xs font-bold uppercase tracking-wider mb-3">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                <span>{sectionBadge}</span>
              </div>
            </ScrollReveal>

            <AnimatedText
              as="h2"
              triggerKey={sectionTitle}
              className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-[#1A175A] tracking-tight block"
            >
              {sectionTitle}
            </AnimatedText>

            <div className="mt-3 flex items-center justify-center gap-1.5" aria-hidden="true">
              <span className="h-1 w-20 rounded-full bg-[#1D4ED8]/75" />
              <span className="h-1 w-3 rounded-full bg-[#1A175A]" />
            </div>

            <AnimatedText
              as="p"
              mode="words"
              delay={120}
              triggerKey={sectionSubtitle}
              className="text-slate-600 text-sm sm:text-base mt-3"
            >
              {sectionSubtitle}
            </AnimatedText>
          </div>

          {/* Carousel Stage with Left & Right Arrows */}
          <div className="relative flex items-center">
            {/* Left Arrow Button */}
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous clinician review"
              className="absolute -left-2 sm:-left-5 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white text-[#1A175A] border border-slate-200 shadow-md hover:bg-[#1A175A] hover:text-white hover:border-[#1A175A] hover:scale-105 active:scale-95 transition-all duration-200 flex items-center justify-center cursor-pointer touch-manipulation"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            {/* 3-Card Responsive Carousel Grid */}
            <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 px-6 sm:px-8 items-stretch">
              {visibleIndices.map(({ index, position }) => {
                const review = reviews[index];
                if (!review) return null;
                const rating = Math.min(5, Math.max(1, Number(review.rating) || 5));
                const nameStr = String(review.reviewerName || 'Clinician');
                const initial =
                  nameStr.replace(/^(Dr\.|Mr\.|Ms\.|Sr\.)\s*/i, '').charAt(0).toUpperCase() ||
                  nameStr.charAt(0).toUpperCase();

                const isCenter = position === 'center';

                return (
                  <div
                    key={`${review.id}-${position}`}
                    onClick={() => {
                      if (!isCenter) setActiveIndex(index);
                    }}
                    className={`${
                      isCenter ? 'flex' : 'hidden md:flex'
                    } bg-white rounded-3xl p-6 sm:p-7 border flex-col justify-between relative group transition-all duration-300 ease-out cursor-pointer ${
                      isCenter
                        ? 'border-[#1A175A]/25 shadow-brand-lg md:-translate-y-2 md:scale-[1.03] z-10'
                        : 'border-slate-200/90 shadow-sm opacity-95 hover:opacity-100'
                    } hover:-translate-y-3 hover:scale-[1.03] hover:shadow-brand-lg hover:border-[#1A175A]/45`}
                  >
                    <Quote className="w-9 h-9 text-blue-100 absolute top-5 right-5 pointer-events-none group-hover:text-blue-200 transition-colors duration-300" />

                    <div>
                      {/* Reviewer Avatar + Rating */}
                      <div className="flex items-center justify-between gap-2 mb-4">
                        <div className="flex items-center gap-1">
                          {Array.from({ length: rating }).map((_, i) => (
                            <Star key={i} className="w-4 h-4 fill-[#1A175A] text-[#1A175A]" />
                          ))}
                          <span className="ml-1.5 text-xs font-bold text-slate-800">
                            {rating.toFixed(1)} / 5.0
                          </span>
                        </div>
                      </div>

                      {review.title && (
                        <h3 className="text-sm sm:text-base font-bold text-[#1A175A] mb-2 group-hover:text-[#1D4ED8] transition-colors">
                          {review.title}
                        </h3>
                      )}

                      {/* Review Text */}
                      <p className="text-slate-700 text-xs sm:text-sm leading-relaxed italic mb-5">
                        &ldquo;{review.body}&rdquo;
                      </p>

                      {/* Product Tag */}
                      {review.productName && (
                        <div className="mb-5 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-600 font-medium group-hover:bg-blue-50/50 group-hover:border-blue-100 transition-colors">
                          <span className="font-bold text-[#1A175A]">Product: </span>
                          <Link
                            to={review.productHref || '/products'}
                            onClick={(e) => e.stopPropagation()}
                            className="hover:underline text-blue-700"
                          >
                            {review.productName}
                          </Link>
                        </div>
                      )}
                    </div>

                    {/* Reviewer Details */}
                    <div className="flex items-center gap-3.5 pt-4 border-t border-slate-100">
                      <div className="relative w-11 h-11 rounded-full bg-[#1A175A] text-white flex items-center justify-center font-bold text-sm shrink-0 group-hover:ring-4 group-hover:ring-blue-100 transition-all">
                        {initial}
                        {review.isVerifiedPurchase && (
                          <div className="absolute -bottom-1 -right-1 bg-blue-600 text-white rounded-full p-0.5">
                            <CheckCircle2 className="w-3.5 h-3.5 fill-blue-600 text-white" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <h4 className="font-bold text-[#1A175A] text-sm sm:text-base truncate">
                          {review.reviewerName}
                        </h4>
                        <p className="text-[11px] text-slate-500 truncate">{review.role}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right Arrow Button */}
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next clinician review"
              className="absolute -right-2 sm:-right-5 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white text-[#1A175A] border border-slate-200 shadow-md hover:bg-[#1A175A] hover:text-white hover:border-[#1A175A] hover:scale-105 active:scale-95 transition-all duration-200 flex items-center justify-center cursor-pointer touch-manipulation"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Pagination Dots */}
          {total > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2" aria-label="Review slides">
              {reviews.map((review, idx) => (
                <button
                  key={review.id || idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Show review ${idx + 1}`}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    safeActive === idx
                      ? 'w-7 bg-[#1A175A]'
                      : 'w-2 bg-slate-300 hover:bg-slate-400'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default SeenInANR;
