import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import useStorefrontSetting from '../hooks/useStorefrontSetting';

const resolveMediaUrl = (url) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  const base = (import.meta.env.VITE_API_URL || '').replace(/\/api\/?$/, '');
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
};

export const PRESET_SOCIAL_ICONS = {
  instagram: (
    <svg viewBox="0 0 24 24" className="w-full h-full">
      <defs>
        <radialGradient id="igGrad" cx="30%" cy="107%" r="150%">
          <stop offset="0%" stopColor="#fdf497" />
          <stop offset="5%" stopColor="#fdf497" />
          <stop offset="45%" stopColor="#fd5949" />
          <stop offset="60%" stopColor="#d6249f" />
          <stop offset="90%" stopColor="#285AEB" />
        </radialGradient>
      </defs>
      <circle cx="12" cy="12" r="12" fill="url(#igGrad)" />
      <rect x="6" y="6" width="12" height="12" rx="3.5" fill="none" stroke="#fff" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="2.8" fill="none" stroke="#fff" strokeWidth="1.6" />
      <circle cx="15.5" cy="8.5" r="0.8" fill="#fff" />
    </svg>
  ),
  facebook: (
    <svg viewBox="0 0 24 24" className="w-full h-full">
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <path d="M13.5 19v-6.2h2.1l.3-2.4h-2.4V8.8c0-.7.2-1.2 1.2-1.2h1.3V5.4c-.2 0-1-.1-1.9-.1-1.9 0-3.2 1.1-3.2 3.3v1.8H8.8v2.4h2.1V19h2.6z" fill="#fff" />
    </svg>
  ),
  youtube: (
    <svg viewBox="0 0 24 24" className="w-full h-full">
      <circle cx="12" cy="12" r="12" fill="#FF0000" />
      <path d="M17.8 9.2a1.5 1.5 0 0 0-1.1-1.1C15.7 7.8 12 7.8 12 7.8s-3.7 0-4.7.3a1.5 1.5 0 0 0-1.1 1.1c-.3 1-.3 2.8-.3 2.8s0 1.8.3 2.8a1.5 1.5 0 0 0 1.1 1.1c1 .3 4.7.3 4.7.3s3.7 0 4.7-.3a1.5 1.5 0 0 0 1.1-1.1c.3-1 .3-2.8.3-2.8s0-1.8-.3-2.8z" fill="#fff" />
      <polygon points="10.6,13.9 14.3,12 10.6,10.1" fill="#FF0000" />
    </svg>
  ),
  whatsapp: (
    <svg viewBox="0 0 24 24" className="w-full h-full">
      <circle cx="12" cy="12" r="12" fill="#25D366" />
      <path
        d="M12.04 5.5a6.45 6.45 0 0 0-5.57 9.7l-.92 3.35 3.43-.9a6.46 6.46 0 0 0 3.06.78h.01a6.46 6.46 0 0 0 6.45-6.46A6.46 6.46 0 0 0 12.04 5.5zm0 11.84h-.01a5.36 5.36 0 0 1-2.73-.75l-.2-.12-2.03.53.54-1.98-.13-.2a5.37 5.37 0 0 1 4.56-8.22 5.37 5.37 0 0 1 5.37 5.37 5.38 5.38 0 0 1-5.37 5.37zm2.94-4.02c-.16-.08-.95-.47-1.1-.52-.15-.05-.26-.08-.36.08-.11.16-.42.52-.51.63-.09.11-.19.12-.35.04-.16-.08-.68-.25-1.3-.8-.48-.43-.8-.96-.9-1.12-.09-.16-.01-.25.07-.33.07-.07.16-.19.24-.28.08-.09.11-.16.16-.27.05-.11.03-.2-.01-.28-.04-.08-.36-.87-.5-1.2-.13-.31-.26-.27-.36-.27h-.31c-.11 0-.28.04-.43.2-.15.16-.56.55-.56 1.34 0 .79.58 1.55.66 1.66.08.11 1.13 1.73 2.74 2.42.38.16.68.26.91.33.38.12.73.1 1.01.06.31-.05.95-.39 1.08-.76.13-.38.13-.7.09-.76-.04-.07-.15-.11-.31-.19z"
        fill="#fff"
      />
    </svg>
  ),
};

export const renderSocialIcon = (item) => {
  if (item?.iconType === 'upload' && item?.iconUrl) {
    return (
      <img
        src={resolveMediaUrl(item.iconUrl)}
        alt={item.label || 'Social'}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover rounded-full"
      />
    );
  }
  if (item?.iconKey && PRESET_SOCIAL_ICONS[item.iconKey]) {
    return PRESET_SOCIAL_ICONS[item.iconKey];
  }
  return <ExternalLink className="w-5 h-5" />;
};

const FloatingSocialBar = () => {
  const { data: socialData } = useStorefrontSetting('social_links');
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        setScrolled(window.scrollY > 360);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const links = Array.isArray(socialData?.links)
    ? socialData.links.filter((item) => item.enabled !== false && item.url)
    : [];

  if (links.length === 0) return null;

  return (
    <div
      aria-label="Social media links"
      className={`fixed bottom-20 lg:bottom-8 right-4 lg:right-8 z-30 flex flex-col gap-2.5 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        scrolled ? '-translate-y-16' : 'translate-y-0'
      }`}
    >
      {links.map((item) => (
        <a
          key={item.id || item.label}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={item.label}
          title={item.label}
          className="flex h-11 w-11 items-center justify-center rounded-full overflow-hidden shadow-lg shadow-black/20 hover:-translate-y-0.5 hover:shadow-xl active:scale-95 transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] bg-white"
        >
          {renderSocialIcon(item)}
        </a>
      ))}
    </div>
  );
};

export default FloatingSocialBar;
