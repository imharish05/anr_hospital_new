import React, { useEffect, useRef } from 'react';
import {
  animateSplitElement,
  animateStaggerElements,
  prefersReducedMotion,
} from '../utils/motion';

/**
 * Masked Split-Text Reveal (`translate3d(0, 85%, 0) -> 0`)
 * Uses lightweight word chunks or compact character stagger for smooth 60fps playback.
 */
export const AnimatedText = ({
  as: Tag = 'span',
  children,
  text,
  className = '',
  mode = 'words',
  delay = 0,
  stagger,
  duration = 560,
  immediate = false,
  triggerKey,
  ...rest
}) => {
  const containerRef = useRef(null);
  const rawText = typeof text === 'string' ? text : typeof children === 'string' ? children : '';
  const words = rawText ? rawText.trim().split(/\s+/) : [];
  // Always animate by words for smooth 60fps+ scroll without creating 30+ character GPU layers
  const effectiveMode = mode === 'chars' && rawText.length <= 12 ? 'chars' : 'words';

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !rawText) return;

    if (prefersReducedMotion()) {
      el.classList.remove('brisko-text-pending');
      return;
    }

    el.classList.add('brisko-text-pending');

    const defaultStagger =
      effectiveMode === 'words'
        ? Math.max(14, Math.min(24, Math.round(120 / Math.max(1, words.length))))
        : Math.max(10, Math.min(16, Math.round(120 / Math.max(1, rawText.length))));
    const actualStagger = stagger ?? defaultStagger;

    const run = () => {
      if (!el.classList.contains('brisko-text-pending')) return;
      el.classList.remove('brisko-text-pending');
      animateSplitElement(el, { delay, stagger: actualStagger, duration });
    };

    if (immediate) {
      const id = requestAnimationFrame(run);
      return () => cancelAnimationFrame(id);
    }

    if (typeof IntersectionObserver === 'undefined') {
      run();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          run();
          observer.disconnect();
        }
      },
      { threshold: 0.05, rootMargin: '0px 0px -40px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [rawText, effectiveMode, words.length, delay, stagger, duration, immediate, triggerKey]);

  if (!rawText) {
    return (
      <Tag className={className} {...rest}>
        {children}
      </Tag>
    );
  }

  return (
    <Tag
      ref={containerRef}
      className={`${prefersReducedMotion() ? '' : 'brisko-text-pending'} ${className}`.trim()}
      aria-label={rawText}
      {...rest}
    >
      {words.map((word, wIdx) => (
        <React.Fragment key={`${wIdx}-${word}`}>
          <span className="brisko-word" aria-hidden="true">
            {effectiveMode === 'words' ? (
              <span className="brisko-ch">{word}</span>
            ) : (
              Array.from(word).map((ch, cIdx) => (
                <span key={cIdx} className="brisko-ch">
                  {ch}
                </span>
              ))
            )}
          </span>
          {wIdx < words.length - 1 ? ' ' : ''}
        </React.Fragment>
      ))}
    </Tag>
  );
};

/**
 * Scroll Reveal Wrapper (supports single block or staggered child grid/list).
 */
export const ScrollReveal = ({
  as: Tag = 'div',
  children,
  className = '',
  direction = 'up',
  delay = 0,
  duration = 680,
  staggerChildren = false,
  staggerSelector,
  staggerMs = 55,
  immediate = false,
  triggerKey,
  ...rest
}) => {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (prefersReducedMotion()) {
      el.classList.remove('brisko-reveal-pending');
      return;
    }

    el.classList.add('brisko-reveal-pending');

    const play = () => {
      if (!el.classList.contains('brisko-reveal-pending')) return;
      el.classList.remove('brisko-reveal-pending');

      if (staggerChildren || staggerSelector) {
        const targets = staggerSelector
          ? el.querySelectorAll(staggerSelector)
          : el.children;

        animateStaggerElements(targets, {
          y: direction === 'down' ? -26 : direction === 'none' || direction === 'left' || direction === 'right' ? 0 : 28,
          x: direction === 'left' ? 36 : direction === 'right' ? -36 : 0,
          scale: direction === 'zoom-in' ? 0.88 : direction === 'zoom-out' ? 1.07 : direction === 'pop' ? 0.9 : 0.96,
          delay,
          stagger: staggerMs,
          duration,
        });
        return;
      }

      const initialTransform =
        direction === 'down'
          ? 'translate3d(0, -32px, 0) scale(0.98)'
          : direction === 'left'
          ? 'translate3d(48px, 0, 0) scale(0.98)'
          : direction === 'right'
          ? 'translate3d(-48px, 0, 0) scale(0.98)'
          : direction === 'zoom-in'
          ? 'translate3d(0, 18px, 0) scale(0.88)'
          : direction === 'zoom-out'
          ? 'translate3d(0, 14px, 0) scale(1.08)'
          : direction === 'pop'
          ? 'scale(0.86)'
          : direction === 'scale'
          ? 'scale(0.92)'
          : 'translate3d(0, 36px, 0) scale(0.97)';

      const easing = 'cubic-bezier(0.16, 1, 0.3, 1)';

      try {
        const anim = el.animate(
          [
            { opacity: 0, transform: initialTransform },
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
          ],
          {
            duration,
            delay,
            easing,
            fill: 'both',
          }
        );
        anim.onfinish = () => {
          anim.cancel();
        };
      } catch {
        el.style.opacity = '1';
      }
    };

    if (immediate) {
      const id = requestAnimationFrame(play);
      return () => cancelAnimationFrame(id);
    }

    if (typeof IntersectionObserver === 'undefined') {
      play();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          play();
          observer.disconnect();
        }
      },
      { threshold: 0.05, rootMargin: '0px 0px -50px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [direction, delay, duration, staggerChildren, staggerSelector, staggerMs, immediate, triggerKey]);

  return (
    <Tag
      ref={ref}
      className={`${prefersReducedMotion() ? '' : 'brisko-reveal-pending'} ${className}`.trim()}
      {...rest}
    >
      {children}
    </Tag>
  );
};
