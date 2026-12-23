/*
 * Embroidery catalogue: icon artwork, thread colours, fonts and the price rule.
 *
 * Plain data and functions only (no React) so the same file can be used by the Admin app.
 * A copy lives at Admin/src/utils/embroideryCatalog.js — keep the two identical.
 *
 * Every icon here is original artwork drawn for ANR Hospital Garments on a 48 x 48 grid.
 * `currentColor` parts take the thread colour the customer picks.
 */

const LINE = 'fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';
const RED = '#DC2626';

const CADUCEUS =
  '<circle cx="24" cy="7" r="3" fill="currentColor"/>' +
  `<path d="M24 10V43" ${LINE}/>` +
  '<path d="M22 16C18 12 12 11 6 13C9 14 11 16 12 18.5C15.5 17.6 18.7 17.5 22 18Z" fill="currentColor"/>' +
  '<path d="M26 16C30 12 36 11 42 13C39 14 37 16 36 18.5C32.5 17.6 29.3 17.5 26 18Z" fill="currentColor"/>' +
  `<path d="M24 20C31 22 31 27.5 24 30C17 32.5 17 38 24 40" ${LINE}/>` +
  `<path d="M24 20C17 22 17 27.5 24 30C31 32.5 31 38 24 40" ${LINE}/>`;

const HEART_PATH =
  'M24 41C24 41 7 30.5 7 18.5C7 12.7 11.5 8.5 16.8 8.5C19.8 8.5 22.4 9.9 24 12.2C25.6 9.9 28.2 8.5 31.2 8.5C36.5 8.5 41 12.7 41 18.5C41 30.5 24 41 24 41Z';

const TOOTH_PATH =
  'M16 6C10 6 7 10.5 7 16C7 21 9 24 10 29C11 34 11 41 14.5 41C18 41 17 31 21 31H27C31 31 30 41 33.5 41C37 41 37 34 38 29C39 24 41 21 41 16C41 10.5 38 6 32 6C29 6 27 8 24 8C21 8 19 6 16 6Z';

const sixBarStar = (colour) =>
  `<g fill="${colour}">` +
  '<rect x="19" y="4" width="10" height="40" rx="2"/>' +
  '<rect x="19" y="4" width="10" height="40" rx="2" transform="rotate(60 24 24)"/>' +
  '<rect x="19" y="4" width="10" height="40" rx="2" transform="rotate(120 24 24)"/>' +
  '</g>' +
  '<path d="M24 11V37" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>' +
  '<path d="M24 15C28.5 17 28.5 21.5 24 23.5C19.5 25.5 19.5 30 24 32" fill="none" stroke="#FFFFFF" stroke-width="1.7" stroke-linecap="round"/>';

export const BUILT_IN_ICONS = [
  { id: 'caduceus_white', name: 'Caduceus', specialty: 'General medicine', svg: CADUCEUS },
  { id: 'caduceus_red', name: 'Caduceus (red)', specialty: 'Emergency care', svg: `<g style="color:${RED}">${CADUCEUS}</g>` },
  { id: 'medical_cross', name: 'Medical cross', specialty: 'Hospital staff', svg: `<path d="M19 6H29V19H42V29H29V42H19V29H6V19H19Z" fill="${RED}"/>` },
  { id: 'heart', name: 'Heart', specialty: 'Cardiology', svg: `<path d="${HEART_PATH}" fill="${RED}"/>` },
  {
    id: 'vector_heart',
    name: 'Heartbeat',
    specialty: 'Cardiac care',
    svg:
      `<path d="${HEART_PATH}" fill="none" stroke="${RED}" stroke-width="2.6" stroke-linejoin="round"/>` +
      `<path d="M11 23H18L21 17L26 30L29 23H37" ${LINE}/>`,
  },
  {
    id: 'vector_heart_a',
    name: 'Pulse',
    specialty: 'ICU and monitoring',
    svg:
      `<circle cx="24" cy="24" r="17" ${LINE}/>` +
      `<path d="M9 24H17L20.5 16L26 33L30 24H39" fill="none" stroke="${RED}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  { id: 'ecg', name: 'ECG line', specialty: 'Telemetry', svg: `<path d="M3 27H12L15 20L19 36L24 9L28 33L31 27H45" ${LINE}/>` },
  {
    id: 'red_stethoscope',
    name: 'Stethoscope',
    specialty: 'Clinical diagnosis',
    svg:
      `<g style="color:${RED}">` +
      '<circle cx="13" cy="6" r="2.2" fill="currentColor"/><circle cx="29" cy="6" r="2.2" fill="currentColor"/>' +
      `<path d="M13 8V18A8 8 0 0 0 29 18V8" ${LINE}/>` +
      `<path d="M21 26V31A8.5 8.5 0 0 0 38 31V27" ${LINE}/>` +
      `<circle cx="38" cy="22.5" r="4.5" ${LINE}/><circle cx="38" cy="22.5" r="1.4" fill="currentColor"/>` +
      '</g>',
  },
  {
    id: 'rn',
    name: 'RN badge',
    specialty: 'Nursing',
    svg:
      `<rect x="5" y="12" width="38" height="24" rx="7" ${LINE}/>` +
      '<text x="24" y="29.6" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="800" fill="currentColor">RN</text>',
  },
  { id: 'star_of_life', name: 'Six-bar star', specialty: 'EMS and paramedic', svg: sixBarStar('#1D4ED8') },
  { id: 'caduceus_star_red', name: 'Six-bar star (red)', specialty: 'Trauma and critical care', svg: sixBarStar(RED) },
  {
    id: 'tooth',
    name: 'Tooth',
    specialty: 'Dentistry',
    svg: `<path d="${TOOTH_PATH}" fill="#FFFFFF" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>`,
  },
  {
    id: 'happy_tooth',
    name: 'Smiling tooth',
    specialty: 'Paediatric dentistry',
    svg:
      `<path d="${TOOTH_PATH}" fill="#FFFFFF" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>` +
      '<circle cx="19" cy="17" r="1.7" fill="#1A175A"/><circle cx="29" cy="17" r="1.7" fill="#1A175A"/>' +
      '<path d="M19 22Q24 27 29 22" fill="none" stroke="#1A175A" stroke-width="2" stroke-linecap="round"/>',
  },
  {
    id: 'vector_scalpel',
    name: 'Scalpel',
    specialty: 'Surgery',
    svg:
      '<path d="M27 21L39 9A3.6 3.6 0 0 1 44 14L32 26Z" fill="currentColor"/>' +
      '<path d="M25 23L30 28C25 35 15 40 5 41C8 33 16 27 25 23Z" fill="#CBD5E1" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
  },
  {
    id: 'obgyn',
    name: 'Mother and child',
    specialty: 'Obstetrics and gynaecology',
    svg:
      '<circle cx="17" cy="12" r="5" fill="#DB2777"/>' +
      '<path d="M7 41C7 29 12 21 20 21C27 21 31 25 33 30" fill="none" stroke="#DB2777" stroke-width="3.2" stroke-linecap="round"/>' +
      '<circle cx="31" cy="27" r="4" fill="#F472B6"/>' +
      '<path d="M22 41C22 35.5 26 33 31 33C36 33 40 35.5 40 41Z" fill="#F472B6"/>',
  },
  {
    id: 'nephrology',
    name: 'Kidneys',
    specialty: 'Nephrology and urology',
    svg:
      '<path d="M17 7C10 7 6 13 6 21C6 30 10 39 16 39C20.5 39 21.5 34.5 19.5 30C18 26.5 18 21.5 19.5 18C21.5 13.5 21.5 7 17 7Z" fill="#B4232A"/>' +
      '<path d="M31 7C38 7 42 13 42 21C42 30 38 39 32 39C27.5 39 26.5 34.5 28.5 30C30 26.5 30 21.5 28.5 18C26.5 13.5 26.5 7 31 7Z" fill="#B4232A"/>' +
      '<path d="M20 24C23 26 23.2 32 23.2 43M28 24C25 26 24.8 32 24.8 43" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  },
  {
    id: 'syringe',
    name: 'Syringe',
    specialty: 'Anaesthesia and injections',
    svg:
      '<g transform="rotate(45 24 24)">' +
      `<path d="M18 3H30M24 3V11M15.5 11.5H32.5" ${LINE}/>` +
      '<rect x="18.5" y="11.5" width="11" height="21" rx="2" fill="#FFFFFF" stroke="currentColor" stroke-width="2.4"/>' +
      '<rect x="20.8" y="21" width="6.4" height="9.4" rx="0.8" fill="#38BDF8"/>' +
      '<path d="M24 32.5V46" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
      '</g>',
  },
  {
    id: 'indian_flag',
    name: 'Indian flag',
    specialty: 'National flag',
    svg:
      '<rect x="5" y="11" width="38" height="26" rx="3" fill="#FFFFFF"/>' +
      '<path d="M5 14A3 3 0 0 1 8 11H40A3 3 0 0 1 43 14V19.7H5Z" fill="#FF9933"/>' +
      '<path d="M5 28.3H43V34A3 3 0 0 1 40 37H8A3 3 0 0 1 5 34Z" fill="#138808"/>' +
      '<circle cx="24" cy="24" r="3.3" fill="none" stroke="#000080" stroke-width="1.1"/><circle cx="24" cy="24" r="0.8" fill="#000080"/>' +
      '<rect x="5" y="11" width="38" height="26" rx="3" fill="none" stroke="#94A3B8" stroke-width="1"/>',
  },
];

export const THREAD_COLORS = [
  { id: 'white', name: 'White', hex: '#FFFFFF' },
  { id: 'black', name: 'Black', hex: '#111111' },
  { id: 'navy', name: 'Navy', hex: '#1A175A' },
  { id: 'silver', name: 'Silver grey', hex: '#9CA3AF' },
  { id: 'red', name: 'Red', hex: '#C81E1E' },
  { id: 'pink', name: 'Pink', hex: '#EE90A0' },
  { id: 'gold', name: 'Gold', hex: '#D9A520' },
  { id: 'lime', name: 'Neon lime', hex: '#C9F31D' },
];

export const FONT_OPTIONS = [
  { id: 'block', name: 'Block', sample: 'Dr. Name', family: '"Inter", "Segoe UI", Arial, sans-serif', weight: 800, uppercase: false, italic: false },
  { id: 'script', name: 'Script', sample: 'Dr. Name', family: '"Segoe Script", "Brush Script MT", "Snell Roundhand", cursive', weight: 600, uppercase: false, italic: true },
];

export const MAX_PANT_TEXT = 22;
export const LOGO_MAX_MB = 5;
export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const LOGO_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

export const DEFAULT_EMBROIDERY_SETTINGS = {
  enabled: true,
  namePrice: 199,
  logoPrice: 100,
  bundlePrice: 299,
  bottomPrice: 199,
  fullBundlePrice: 598,
  bundlePackageEnabled: true,
  bundlePackageTitle: 'Embroidery Bundle',
  bundlePackageDescription: '',
  topPackageEnabled: true,
  topPackageTitle: 'Top Embroidery',
  topPackageDescription: 'Your name and icon/logo, stitched on your scrub top.',
  bottomPackageEnabled: true,
  bottomPackageTitle: 'Bottom Embroidery',
  bottomPackageBadge: 'New',
  bottomPackageDescription: 'Your name on your scrub bottom',
  maxNameLength: 22,
  maxDeptLength: 22,
  allowLogoUpload: true,
  enablePresetIcons: true,
};

const clampInt = (value, min, max, fallback) => {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

/** Fills in anything missing from the saved Admin settings. */
export const normalizeEmbroiderySettings = (saved) => {
  const s = saved && typeof saved === 'object' ? saved : {};
  const d = DEFAULT_EMBROIDERY_SETTINGS;
  // Same fallback the server uses: a missing or zero price means the default price.
  const price = (key) => Number(s[key]) || d[key];
  return {
    enabled: s.enabled !== false,
    namePrice: price('namePrice'),
    logoPrice: price('logoPrice'),
    bundlePrice: price('bundlePrice'),
    bottomPrice: price('bottomPrice'),
    fullBundlePrice: Number(s.fullBundlePrice) || Math.max(1, price('bundlePrice') + price('bottomPrice')),
    bundlePackageEnabled: s.bundlePackageEnabled !== false,
    bundlePackageTitle: String(s.bundlePackageTitle || d.bundlePackageTitle).trim() || d.bundlePackageTitle,
    bundlePackageDescription: String(s.bundlePackageDescription ?? d.bundlePackageDescription ?? '').trim(),
    topPackageEnabled: s.topPackageEnabled !== false,
    topPackageTitle: String(s.topPackageTitle || d.topPackageTitle).trim() || d.topPackageTitle,
    topPackageDescription: String(s.topPackageDescription || d.topPackageDescription).trim() || d.topPackageDescription,
    bottomPackageEnabled: s.bottomPackageEnabled !== false,
    bottomPackageTitle: String(s.bottomPackageTitle || d.bottomPackageTitle).trim() || d.bottomPackageTitle,
    bottomPackageBadge: String(s.bottomPackageBadge ?? d.bottomPackageBadge ?? '').trim(),
    bottomPackageDescription: String(s.bottomPackageDescription || d.bottomPackageDescription).trim() || d.bottomPackageDescription,
    maxNameLength: clampInt(s.maxNameLength, 5, 60, d.maxNameLength),
    maxDeptLength: clampInt(s.maxDeptLength, 5, 60, d.maxDeptLength),
    allowLogoUpload: s.allowLogoUpload !== false,
    enablePresetIcons: s.enablePresetIcons !== false,
  };
};

const parseDeep = (value) => {
  let out = value;
  let guard = 0;
  while (typeof out === 'string' && guard < 4) {
    guard += 1;
    try {
      const parsed = JSON.parse(out);
      if (parsed === out) break;
      out = parsed;
    } catch {
      break;
    }
  }
  return out;
};

/** Accepts an embroidery object or its JSON string; returns an object or null. */
export const parseEmbroidery = (raw) => {
  const emb = parseDeep(raw);
  return emb && typeof emb === 'object' && !Array.isArray(emb) ? emb : null;
};

/**
 * The embroidery charge for one garment.
 *
 * This MUST stay identical to `embroideryCharge` in Server/controllers/orderController.js:
 * the server bills from that function and ignores any price the browser sends.
 */
export const calcEmbroideryPrice = (rawEmbroidery, settings) => {
  const emb = parseEmbroidery(rawEmbroidery);
  if (!emb) return 0;
  const prices = normalizeEmbroiderySettings(settings);
  if (emb.scope === 'bundle') return prices.bundlePrice;
  if (emb.scope === 'bottom') return prices.bottomPrice;
  const hasIcon = Boolean(emb.enableIcon && (emb.selectedIconId || emb.customLogoUrl));
  const hasBottom = Boolean(emb.enableBottom && String(emb.bottomText || '').trim());
  if ((emb.isFullBundle || emb.packageType === 'full_bundle') && hasIcon && hasBottom) {
    return prices.fullBundlePrice;
  }
  let total = hasIcon ? prices.bundlePrice : prices.namePrice;
  if (hasBottom) total += prices.bottomPrice;
  return total;
};

export const findBuiltInIcon = (id) => BUILT_IN_ICONS.find((icon) => icon.id === id) || null;
export const findThread = (idOrName) => {
  if (!idOrName) return null;
  const key = String(idOrName).trim().toLowerCase();
  return THREAD_COLORS.find((c) => c.id.toLowerCase() === key || c.name.toLowerCase() === key) || null;
};
export const findFont = (id) => FONT_OPTIONS.find((f) => f.id === id) || FONT_OPTIONS[0];

const PLACEMENT_LABELS = {
  left_chest: 'Left chest, above the pocket',
  right_chest: 'Right chest',
  icon_above_name_on_left_chest: 'Icon above name on left chest',
  icon_on_left_chest: 'Icon on left chest',
  both_chests: 'Name on left chest, icon on right chest',
  bottom_pant: 'Pant, below the left pocket',
};

export const placementLabel = (placement) => {
  if (!placement) return '';
  const key = String(placement).toLowerCase().replace(/[-\s]+/g, '_');
  return PLACEMENT_LABELS[key] || String(placement).replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

/**
 * One tidy view of an embroidery record, whichever version of the storefront saved it.
 * Older carts and orders used doctorName / designation / threadColor / logoUrl.
 */
export const describeEmbroidery = (rawEmbroidery) => {
  const emb = parseEmbroidery(rawEmbroidery);
  if (!emb) return null;

  const line1 = String(emb.line1 || emb.doctorName || '').trim();
  const line2 = String(emb.line2 || emb.designation || '').trim();
  const pantText = String(emb.bottomText || '').trim();
  const thread = findThread(emb.threadColorId) || findThread(emb.threadColorName) || findThread(emb.threadColor);
  const threadName = emb.threadColorName || thread?.name || emb.threadColor || '';
  const threadHex = emb.threadColorHex || thread?.hex || '';
  const font = emb.fontName || (emb.fontId ? findFont(emb.fontId).name : '');

  const logoPath = emb.customLogoPath || emb.logoUrl || emb.customLogoUrl || '';
  const hasLogo = Boolean(logoPath) || emb.selectedIconId === 'custom_logo' || Boolean(emb.hasLogo);
  const builtIn = !hasLogo && emb.selectedIconId ? findBuiltInIcon(emb.selectedIconId) : null;
  const libraryIconPath = !hasLogo && !builtIn ? emb.selectedIconPath || emb.selectedIconUrl || '' : '';
  const iconWanted = emb.enableIcon !== false && (hasLogo || Boolean(builtIn) || Boolean(libraryIconPath));

  const hasTop = Boolean(line1 || line2 || iconWanted);
  if (!hasTop && !pantText) return null;

  return {
    line1,
    line2,
    pantText,
    font,
    fontId: emb.fontId || 'block',
    threadName,
    threadHex,
    hasTop,
    // Lettering and thread only matter when some text is stitched
    hasText: Boolean(line1 || line2 || pantText),
    icon: iconWanted
      ? {
          kind: hasLogo ? 'logo' : builtIn ? 'builtin' : 'library',
          name: hasLogo ? emb.customLogoName || emb.logoFileName || 'Uploaded logo' : emb.selectedIconName || builtIn?.name || 'Icon',
          svg: builtIn?.svg || '',
          path: hasLogo ? logoPath : libraryIconPath,
        }
      : null,
    placement: placementLabel(emb.placement) || (hasTop && pantText ? 'Chest and pant' : pantText ? placementLabel('bottom_pant') : placementLabel('left_chest')),
    price: Number(emb.price) || 0,
  };
};
