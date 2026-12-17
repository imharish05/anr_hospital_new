/**
 * Brisko-inspired Motion Engine (Zero-dependency, GPU-accelerated)
 * - Scoped circular clip-path Dark -> Light reveal for Navbar items
 * - Split-text masked character/word reveals
 * - Scroll reveal & child stagger choreography
 */

export const prefersReducedMotion = () => {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

/**
 * Computes pointer coordinates (x, y) local to `element` along with the exact
 * distance from (x, y) to the farthest corner of `element` (Pythagorean radius).
 */
export function getElementCircleMetrics(element, event) {
  if (!element || typeof element.getBoundingClientRect !== 'function') {
    return { x: 24, y: 18, maxRadius: 160 };
  }

  const rect = element.getBoundingClientRect();
  const w = Math.max(rect.width, 1);
  const h = Math.max(rect.height, 1);

  let x = w / 2;
  let y = h / 2;

  if (
    event &&
    typeof event.clientX === 'number' &&
    typeof event.clientY === 'number' &&
    (event.clientX !== 0 || event.clientY !== 0)
  ) {
    x = Math.min(Math.max(0, event.clientX - rect.left), w);
    y = Math.min(Math.max(0, event.clientY - rect.top), h);
  }

  const maxRadius = Math.ceil(
    Math.hypot(Math.max(x, w - x), Math.max(y, h - y))
  ) + 2;

  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
    maxRadius,
  };
}

const SMOOTH_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

/**
 * Splits text nodes / elements cleanly and animates each word
 * rising out of a masked container (`translate3d(0, 55%, 0) -> 0`).
 * Capped stagger keeps long headings fluid and prevents GPU layer thrashing.
 */
export function animateSplitElement(container, { delay = 0, stagger = 28, duration = 620 } = {}) {
  if (!container || prefersReducedMotion()) return;

  const chunks = container.querySelectorAll('.brisko-ch');
  if (!chunks.length) return;

  const maxTotalStagger = 180;
  const effectiveStagger =
    chunks.length > 1 ? Math.min(stagger, Math.round(maxTotalStagger / (chunks.length - 1))) : 0;

  chunks.forEach((ch, idx) => {
    const anim = ch.animate(
      [
        { transform: 'translate3d(0, 75%, 0)', opacity: 0 },
        { transform: 'translate3d(0, 0, 0)', opacity: 1 },
      ],
      {
        duration,
        delay: delay + idx * effectiveStagger,
        easing: SMOOTH_EASE,
        fill: 'both',
      }
    );

    anim.onfinish = () => {
      anim.cancel();
    };
  });
}

/**
 * Staggers a list of DOM elements into view (smooth GPU-composited reveal).
 */
export function animateStaggerElements(
  elements,
  { y = 28, x = 0, scale = 0.95, delay = 0, stagger = 55, duration = 640 } = {}
) {
  const list = Array.from(elements || []);
  if (!list.length) return;

  if (prefersReducedMotion()) {
    list.forEach((el) => {
      el.style.opacity = '';
      el.style.transform = '';
    });
    return;
  }

  const maxTotalStagger = 300;
  const effectiveStagger =
    list.length > 1 ? Math.min(stagger, Math.round(maxTotalStagger / (list.length - 1))) : 0;

  list.forEach((el, idx) => {
    const anim = el.animate(
      [
        { opacity: 0, transform: `translate3d(${x}px, ${y}px, 0) scale(${scale})` },
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
      ],
      {
        duration,
        delay: delay + idx * effectiveStagger,
        easing: SMOOTH_EASE,
        fill: 'both',
      }
    );

    anim.onfinish = () => {
      anim.cancel();
    };
  });
}
