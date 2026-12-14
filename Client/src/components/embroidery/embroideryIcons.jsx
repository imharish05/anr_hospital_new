import React from 'react';
import { BUILT_IN_ICONS, THREAD_COLORS, FONT_OPTIONS } from './embroideryCatalog';

export { BUILT_IN_ICONS, THREAD_COLORS, FONT_OPTIONS };

// Older code imported the icon list under this name
export const MEDICAL_ICONS = BUILT_IN_ICONS;

/**
 * Draws one embroidery icon.
 *  - a built-in icon: pass `svg` (markup from the catalogue); `color` tints its thread-coloured parts
 *  - an uploaded icon or a customer logo: pass `src`
 */
export const EmbroideryIcon = ({ svg = '', src = '', name = '', size = 40, color = '#1A175A', className = '' }) => {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className={`object-contain ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  if (!svg) return null;
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      role="img"
      aria-label={name}
      className={className}
      style={{ color }}
      // Static artwork from embroideryCatalog.js, never user input
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};
