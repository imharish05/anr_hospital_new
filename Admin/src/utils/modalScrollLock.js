const isVisibleFullscreenOverlay = (el) => {
  if (!el || el.nodeType !== 1) return false;
  if (el.hasAttribute('data-admin-shell')) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.pointerEvents === 'none' ||
    style.position !== 'fixed'
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width >= window.innerWidth * 0.85 && rect.height >= window.innerHeight * 0.85;
};

/**
 * Globally locks background page and admin <main> scrolling whenever any
 * modal, drawer, or fullscreen popup overlay is open in the foreground.
 */
export const installModalScrollLock = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};

  let rafId = null;
  let locked = false;

  const syncLock = () => {
    rafId = null;
    const candidates = document.querySelectorAll('.fixed, [role="dialog"][aria-modal="true"]');
    let hasOpen = false;
    for (let i = 0; i < candidates.length; i++) {
      if (isVisibleFullscreenOverlay(candidates[i])) {
        hasOpen = true;
        break;
      }
    }

    if (hasOpen !== locked) {
      locked = hasOpen;
      document.documentElement.classList.toggle('modal-scroll-locked', locked);
      document.body.classList.toggle('modal-scroll-locked', locked);
    }
  };

  const scheduleSync = () => {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(syncLock);
  };

  const observer = new MutationObserver(scheduleSync);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'aria-hidden', 'aria-modal'],
  });
  window.addEventListener('resize', scheduleSync, { passive: true });
  syncLock();

  return () => {
    observer.disconnect();
    window.removeEventListener('resize', scheduleSync);
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    document.documentElement.classList.remove('modal-scroll-locked');
    document.body.classList.remove('modal-scroll-locked');
  };
};
