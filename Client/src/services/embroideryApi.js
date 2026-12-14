import { useEffect, useState } from 'react';
import { fetchSetting, getImageUrl, normalizeColorOption, uploadEmbroideryLogoApi } from './api';
import {
  DEFAULT_EMBROIDERY_SETTINGS,
  LOGO_EXTENSIONS,
  LOGO_MAX_MB,
  LOGO_TYPES,
  normalizeEmbroiderySettings,
} from '../components/embroidery/embroideryCatalog';

/** Admin → Settings → Custom Embroidery, with defaults filled in. */
export const fetchEmbroiderySettings = async () => {
  const saved = await fetchSetting('embroidery').catch(() => null);
  return normalizeEmbroiderySettings(saved);
};

/**
 * Embroidery prices and rules for the storefront.
 * Starts on the defaults so the page can render, then swaps in the saved Admin values.
 */
export const useEmbroiderySettings = () => {
  const [state, setState] = useState({ settings: normalizeEmbroiderySettings(DEFAULT_EMBROIDERY_SETTINGS), loaded: false });

  useEffect(() => {
    let alive = true;
    fetchEmbroiderySettings().then((settings) => {
      if (alive) setState({ settings, loaded: true });
    });
    return () => {
      alive = false;
    };
  }, []);

  return state;
};

/** Icons the admin uploaded and left switched on (Admin → Settings → Embroidery icons). */
export const fetchLibraryIcons = async () => {
  const data = await fetchSetting('embroidery_icons').catch(() => null);
  const list = Array.isArray(data?.icons) ? data.icons : [];
  return list
    .filter((icon) => icon && icon.url && icon.enabled !== false)
    .map((icon) => ({
      id: `lib_${icon.id}`,
      name: icon.name || 'Icon',
      path: icon.url,
      src: getImageUrl(icon.url),
    }));
};

/** Returns an error message, or '' when the file can be used as a logo. */
export const validateLogoFile = (file) => {
  if (!file) return 'Choose an image file.';
  const name = String(file.name || '').toLowerCase();
  const okType = LOGO_TYPES.includes(file.type) || LOGO_EXTENSIONS.some((ext) => name.endsWith(ext));
  if (!okType) return 'Use a PNG, JPG or WEBP image.';
  if (file.size > LOGO_MAX_MB * 1024 * 1024) return `The file is larger than ${LOGO_MAX_MB} MB.`;
  if (file.size === 0) return 'That file is empty.';
  return '';
};

/**
 * Uploads a customer logo. Resolves to `{ url, path, name }`:
 * `path` is what the order keeps, `url` is the same file addressed for an <img>.
 */
export const uploadEmbroideryLogo = async (file) => {
  const problem = validateLogoFile(file);
  if (problem) throw new Error(problem);
  const res = await uploadEmbroideryLogoApi(file);
  const path = res?.url || res?.logoUrl || res?.fileUrl || '';
  if (!path) throw new Error('The logo could not be uploaded. Please try again.');
  return { path, url: res?.absoluteUrl || getImageUrl(path), name: res?.fileName || file.name };
};

/** Address for a stored logo or icon path, wherever the API is hosted. */
export const embroideryImageUrl = (pathOrUrl) => getImageUrl(pathOrUrl || '');

/** Hex colour of the garment for the live preview, from a colour name, hex or colour object. */
export const resolveGarmentHex = (color, fallback = '#1A175A') => {
  if (!color) return fallback;
  const option = normalizeColorOption(typeof color === 'object' ? color : String(color));
  return option?.hex || fallback;
};
