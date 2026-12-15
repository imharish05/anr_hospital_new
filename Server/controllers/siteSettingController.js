const { getUploadedUrl } = require('../utils/fileHelper');
'use strict';
const { SiteSetting } = require('../models');
const { POLICY_DEFAULTS } = require('../content/policyDefaults');

const defaultAboutSettings = {
  hero: {
    eyebrow: 'About ANR Hospital Garments',
    title: 'We are in the Healthcare Industry Since 2019.',
    text: 'Based in Bengaluru, Karnataka. We are specialized in all kinds of Medical Uniforms.\n\nWe manufacture Medical Uniforms and supply directly to Hospitals – Doctors, Nurses & Staff, Medical Colleges, Clinics & Laboratories.',
    imageUrl: '',
    tags: [
      { kicker: 'We are', title: 'Manufacturers', foot: 'Cutting, Stitching, Logo & Name Embroidering at In-house.' },
      { kicker: 'We supply', title: 'Hospitals, Medical Colleges, Clinics, Laboratories', foot: 'One set or a full department' },
      { kicker: 'Based in', title: 'Bengaluru, Karnataka', foot: 'Dispatch across India' },
    ],
  },
  who: {
    eyebrow: 'Who we are',
    title: 'ANR Hospital Garments that only does Hospital Uniforms',
    text: 'In recent times, hospitals in India are growing faster than ever before. Now-a-days, healthcare professionals have been dramatically changing towards hygiene standards, professional identity and comfortable clinical performance.\n\nHence, for the above requirements, medical uniforms have become very vital and are most widely used in Indian hospitals today.\n\nANR Hospital Garments is specialized in medical uniforms and offers:',
    imageUrl: '',
    insetImageUrl: '',
    whatWeMakeTitle: 'What we make',
    whatWeMakeItems: [
      { name: 'Scrub Suits', href: '/products?category=scrub-suits' },
      { name: 'Lab Coats & Aprons', href: '/products?category=lab-coats' },
      { name: 'Underscrubs', href: '/products?category=underscrubs' },
      { name: 'Patient Gowns', href: '/products?category=patient-gowns' },
      { name: 'Patient Wear Sets', href: '/products?category=patient-wear' },
      { name: 'Scrub Caps', href: '/products/scrub-caps' },
    ],
    pillars: [
      { title: 'Quality', sub: 'Premium Fabric & Finish', icon: 'shield' },
      { title: 'Craftsmanship', sub: 'Precision in Every Stitch', icon: 'scissors' },
      { title: 'Reliability', sub: 'On-Time & Consistent Supply', icon: 'truck' },
      { title: 'Healthcare Focus', sub: 'Designed for Better Care', icon: 'heart' },
    ],
  },
  fabrics: {
    eyebrow: 'Fabric',
    title: 'Fabric plays a vital role in Hospital Uniforms because this has a direct impact on Comfort, Durability, Hygiene, Professional Identity & Cost of Ownership',
    text: 'Here is the precise quality of fabrics that are used in Indian Hospitals.',
    list: [
      'Poly-Cotton (PC)',
      'Poly-Viscose (PV)',
      'Cotton Spandex',
      'Colour Lock Technology',
      '3X Cooling',
      'Yarn Dyed',
      'Italian Feel',
      'Anti-Bacterial Fabric',
      'Water Repellent Finish',
      '4-Way Stretch',
      'Spun Shades Threads',
    ],
  },
  mission: 'To provide hospital uniforms that protect and maintain professional identity, comfortable hygiene standards at an affordable price.',
  missionTitle: 'Our mission',
  valuesTitle: 'What we stand for',
  values: [
    'Comfort through long shifts',
    'Durable stitching',
    'Consistent sizing',
    'Honest pricing',
    'Patient dignity',
    'On-time dispatch',
  ],
  missionImages: {
    main: '',
    accent: '',
    anrCare: '/uploads/products/77e26a5d-c13d-4416-a342-85e760820aa7.png',
    inHouse: '/uploads/products/g27mnsxe1jbdzoqpxxmj.png',
  },
  contact: {
    eyebrow: 'Bulk and individual orders',
    title: 'Talk to the people who make it',
    text: 'Tell us what your team wears, how many sets you need, and whether you want names or a hospital logo embroidered. We reply with sizes, pricing and a dispatch date.',
    button: 'Contact us',
    to: '/contact',
  },
  bulkSection: {
    eyebrow: 'For hospitals, clinics and colleges',
    titleLine1: 'Ordering uniforms',
    titleLine2: 'for a whole team',
    text: 'A department order runs the same way every time, from the first message to the cartons reaching your stores.',
    button: 'Request a bulk quote',
    to: '/bulk-order',
    steps: [
      { title: 'Send us your list', text: 'Garment types, colours by department and rough quantities. A photo of what your team wears today helps.' },
      { title: 'Agree sizes and embroidery', text: 'We reply with sizing for each garment and a price for the quantity. Tell us the names, departments or hospital logo to embroider.' },
      { title: 'GST invoice and dispatch', text: 'Every order ships with a GST invoice carrying your GSTIN. Plain garments leave first; embroidered sets follow once stitched.' },
    ],
  },
  office: {
    label: 'Manufacturing & office',
    address: [
      'No. 1205, 12th Cross, 2nd Phase, 1st Stage,',
      'Banashankari, Girinagar, Bengaluru 560085',
    ],
    phone: '9986044574',
    email: 'anr20072010@gmail.com',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=No+1205+12th+Cross+2nd+Phase+1st+Stage+Banashankari+Girinagar+Bengaluru+560085',
  },
};

// True only for the untouched placeholder About copy (another brand's text) that older
// builds seeded automatically. Anything an admin has edited no longer matches.
const isLegacyAboutSeed = (stored) => {
  const eyebrow = String(stored?.hero?.eyebrow || '');
  const heroText = String(stored?.hero?.text || '');
  return /twin a apparels/i.test(eyebrow) || /men's wear, kid's wear/i.test(heroText);
};

/**
 * Embroidery prices and limits saved from Admin → Settings → Custom Embroidery.
 * Prices must be whole rupees of at least ₹1: the order code treats a missing or
 * zero price as "use the default", so a zero here would silently bill the default.
 */
const validateEmbroiderySettings = (input) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, message: 'Embroidery settings must be a JSON object' };
  }
  const defaults = {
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
  const merged = { ...defaults, ...input };
  const priceLabels = {
    namePrice: 'Name price',
    logoPrice: 'Icon / logo add-on price',
    bundlePrice: 'Name + icon price',
    bottomPrice: 'Pant price',
    fullBundlePrice: 'Full bundle package price',
  };
  const clean = {};
  for (const [field, label] of Object.entries(priceLabels)) {
    const value = Number(merged[field]);
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < 1 || value > 100000) {
      return { valid: false, message: `${label} must be a whole number of rupees between 1 and 100000` };
    }
    clean[field] = value;
  }
  if (clean.bundlePrice < clean.namePrice) {
    return { valid: false, message: 'Name + icon price cannot be lower than the name price' };
  }
  const lengthLabels = { maxNameLength: 'Line 1 length', maxDeptLength: 'Line 2 length' };
  for (const [field, label] of Object.entries(lengthLabels)) {
    const value = Number(merged[field]);
    if (!Number.isInteger(value) || value < 5 || value > 60) {
      return { valid: false, message: `${label} must be between 5 and 60 characters` };
    }
    clean[field] = value;
  }
  const asBool = (v) => !(v === false || v === 'false' || v === 0 || v === '0');
  clean.enabled = asBool(merged.enabled);
  clean.allowLogoUpload = asBool(merged.allowLogoUpload);
  clean.enablePresetIcons = asBool(merged.enablePresetIcons);
  clean.bundlePackageEnabled = asBool(merged.bundlePackageEnabled);
  clean.topPackageEnabled = asBool(merged.topPackageEnabled);
  clean.bottomPackageEnabled = asBool(merged.bottomPackageEnabled);
  const text = (val, fallback, maxLen = 160) => String(val ?? fallback).trim().slice(0, maxLen);
  clean.bundlePackageTitle = text(merged.bundlePackageTitle, defaults.bundlePackageTitle, 60) || defaults.bundlePackageTitle;
  clean.bundlePackageDescription = text(merged.bundlePackageDescription, '', 180);
  clean.topPackageTitle = text(merged.topPackageTitle, defaults.topPackageTitle, 60) || defaults.topPackageTitle;
  clean.topPackageDescription = text(merged.topPackageDescription, defaults.topPackageDescription, 180) || defaults.topPackageDescription;
  clean.bottomPackageTitle = text(merged.bottomPackageTitle, defaults.bottomPackageTitle, 60) || defaults.bottomPackageTitle;
  clean.bottomPackageBadge = text(merged.bottomPackageBadge, defaults.bottomPackageBadge, 24);
  clean.bottomPackageDescription = text(merged.bottomPackageDescription, defaults.bottomPackageDescription, 180) || defaults.bottomPackageDescription;
  return { valid: true, cleanData: clean };
};

/* ── Embroidery icon library (site setting key: embroidery_icons) ───────────── */
const ICON_UPLOAD_EXT = /\.(png|jpe?g|webp)$/i;
const ICON_MAX_BYTES = 2 * 1024 * 1024;
const ICON_LIMIT = 60;

const cleanIconList = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((icon) => icon && typeof icon === 'object' && icon.id && icon.url)
    .map((icon) => ({
      id: String(icon.id),
      name: String(icon.name || 'Icon').trim().slice(0, 40) || 'Icon',
      url: String(icon.url),
      enabled: icon.enabled !== false,
      createdAt: icon.createdAt || null,
    }));

const readIconList = async () => {
  const setting = await SiteSetting.findOne({ where: { key: 'embroidery_icons' } });
  if (!setting) return { setting: null, icons: [] };
  let parsed = {};
  try {
    parsed = JSON.parse(setting.value);
  } catch {
    parsed = {};
  }
  return { setting, icons: cleanIconList(parsed.icons) };
};

const writeIconList = async (setting, icons) => {
  const value = JSON.stringify({ icons });
  if (setting) await setting.update({ value });
  else await SiteSetting.create({ key: 'embroidery_icons', value });
};

const removeUploadedFile = (relativeUrl) => {
  const fs = require('fs');
  const path = require('path');
  const uploadsRoot = path.join(__dirname, '..', 'uploads');
  const target = path.normalize(path.join(__dirname, '..', String(relativeUrl || '').replace(/^\/+/, '')));
  // Only ever delete inside Server/uploads
  if (!target.startsWith(uploadsRoot + path.sep)) return;
  fs.promises.unlink(target).catch(() => {});
};

// The upload middleware picks the sub-folder from the request URL, so read it back from the file
const uploadedRelativeUrl = (file) =>
  `/uploads/${require('path').basename(file.destination || 'settings')}/${file.filename}`;

const defaultSocialLinksSettings = {
  links: [
    {
      id: 'instagram',
      label: 'Instagram',
      type: 'link',
      url: 'https://www.instagram.com/',
      whatsappNumber: '',
      iconType: 'preset',
      iconKey: 'instagram',
      iconUrl: '',
      enabled: true,
    },
    {
      id: 'facebook',
      label: 'Facebook',
      type: 'link',
      url: 'https://www.facebook.com/',
      whatsappNumber: '',
      iconType: 'preset',
      iconKey: 'facebook',
      iconUrl: '',
      enabled: true,
    },
    {
      id: 'youtube',
      label: 'YouTube',
      type: 'link',
      url: 'https://www.youtube.com/',
      whatsappNumber: '',
      iconType: 'preset',
      iconKey: 'youtube',
      iconUrl: '',
      enabled: true,
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      type: 'whatsapp',
      url: 'https://wa.me/919986044574',
      whatsappNumber: '9986044574',
      iconType: 'preset',
      iconKey: 'whatsapp',
      iconUrl: '',
      enabled: true,
    },
  ],
};

// POST /site-settings/social-links/upload-icon
const uploadSocialIcon = async (req, res) => {
  const file = req.file || (Array.isArray(req.files) ? req.files[0] : null);
  try {
    if (!file) {
      return res.status(400).json({ success: false, message: 'Choose an icon image to upload' });
    }
    const relativeUrl = uploadedRelativeUrl(file);
    const reject = (message) => {
      removeUploadedFile(relativeUrl);
      return res.status(400).json({ success: false, message });
    };
    if (
      !/\.(png|jpe?g|webp|svg)$/i.test(file.originalname || '') ||
      !/^image\/(png|jpeg|webp|svg\+xml)$/i.test(file.mimetype || '')
    ) {
      return reject('Icons must be PNG, JPG, WEBP, or SVG images');
    }
    if (file.size > ICON_MAX_BYTES) {
      return reject('Icon images must be 2 MB or smaller');
    }
    return res.status(201).json({ success: true, url: relativeUrl });
  } catch (err) {
    console.error('uploadSocialIcon error:', err);
    if (file) removeUploadedFile(uploadedRelativeUrl(file));
    return res.status(500).json({ success: false, message: 'Could not upload the icon' });
  }
};

// POST /site-settings/embroidery-icons  (multipart: icon=<file>, name=<label>)
const addEmbroideryIcon = async (req, res) => {
  const file = req.file || (Array.isArray(req.files) ? req.files[0] : null);
  try {
    if (!file) {
      return res.status(400).json({ success: false, message: 'Choose an icon image to upload' });
    }
    const relativeUrl = uploadedRelativeUrl(file);
    const reject = (message) => {
      removeUploadedFile(relativeUrl);
      return res.status(400).json({ success: false, message });
    };
    if (!ICON_UPLOAD_EXT.test(file.originalname || '') || !/^image\/(png|jpeg|webp)$/i.test(file.mimetype || '')) {
      return reject('Icons must be PNG, JPG or WEBP images');
    }
    if (file.size > ICON_MAX_BYTES) {
      return reject('Icon images must be 2 MB or smaller');
    }
    const name = String(req.body?.name || '').trim().slice(0, 40);
    if (!name) {
      return reject('Give the icon a name');
    }
    const { setting, icons } = await readIconList();
    if (icons.length >= ICON_LIMIT) {
      return reject(`The icon library is full (${ICON_LIMIT} icons). Delete one first.`);
    }
    if (icons.some((icon) => icon.name.toLowerCase() === name.toLowerCase())) {
      return reject(`An icon called "${name}" already exists`);
    }
    const icon = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name,
      url: relativeUrl,
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    const next = [...icons, icon];
    await writeIconList(setting, next);
    return res.status(201).json({ success: true, icon, icons: next });
  } catch (err) {
    console.error('addEmbroideryIcon error:', err);
    if (file) removeUploadedFile(uploadedRelativeUrl(file));
    return res.status(500).json({ success: false, message: 'Could not save the icon' });
  }
};

// PATCH /site-settings/embroidery-icons/:id  { name?, enabled? }
const updateEmbroideryIcon = async (req, res) => {
  try {
    const { setting, icons } = await readIconList();
    const index = icons.findIndex((icon) => icon.id === String(req.params.id));
    if (index === -1) {
      return res.status(404).json({ success: false, message: 'Icon not found' });
    }
    const updated = { ...icons[index] };
    if (req.body && req.body.name !== undefined) {
      const name = String(req.body.name || '').trim().slice(0, 40);
      if (!name) return res.status(400).json({ success: false, message: 'Give the icon a name' });
      if (icons.some((icon, i) => i !== index && icon.name.toLowerCase() === name.toLowerCase())) {
        return res.status(400).json({ success: false, message: `An icon called "${name}" already exists` });
      }
      updated.name = name;
    }
    if (req.body && req.body.enabled !== undefined) {
      updated.enabled = !(req.body.enabled === false || req.body.enabled === 'false');
    }
    const next = icons.map((icon, i) => (i === index ? updated : icon));
    await writeIconList(setting, next);
    return res.json({ success: true, icon: updated, icons: next });
  } catch (err) {
    console.error('updateEmbroideryIcon error:', err);
    return res.status(500).json({ success: false, message: 'Could not update the icon' });
  }
};

// DELETE /site-settings/embroidery-icons/:id
// The image file stays on disk: orders already placed with this icon still need to show it.
const deleteEmbroideryIcon = async (req, res) => {
  try {
    const { setting, icons } = await readIconList();
    const target = icons.find((icon) => icon.id === String(req.params.id));
    if (!target) {
      return res.status(404).json({ success: false, message: 'Icon not found' });
    }
    const next = icons.filter((icon) => icon.id !== target.id);
    await writeIconList(setting, next);
    return res.json({ success: true, icons: next });
  } catch (err) {
    console.error('deleteEmbroideryIcon error:', err);
    return res.status(500).json({ success: false, message: 'Could not delete the icon' });
  }
};

const defaultOtpSettings = {
  inrThreshold: 20000,
  aedThreshold: 800,
  requireCodOtp: true,
  codOnly: true,
};

const defaultInventorySettings = {
  globalLowStockThreshold: 10,
};

const defaultTaxSettings = {
  taxRate: 5,
};

const defaultEmbroiderySettings = {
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

const defaultPaymentSettings = {
  enableCod: true,
  enableOnline: true,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_TBPx9EL1T1aqhC',
  codMinimumOrder: 0,
  codMaximumOrder: 50000,
};

const defaultStorefrontSettings = {
  brandName: 'ANR Hospital Garments',
  slogan: 'ANR Care in every thread',
  email: 'contact@anrhospitalgarments.com',
  phones: ['9986044574', '6363429113'],
  address: 'Banashankari, Bengaluru, Karnataka 560070, India',
  workingHours: 'Mon - Sat: 9:30 AM - 7:00 PM IST',
  googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Banashankari+Bengaluru+Karnataka+560070',
};

const defaultFabricFeaturesSettings = {
  eyebrow: 'Clinical Textile Engineering',
  title: 'Engineered for 14-Hour Hospital Shifts',
  subtitle: 'Every ANR uniform is milled from medical-grade poly-viscose and breathable cotton blends tested for hospital laundering.',
  features: [
    {
      title: 'Fluid-Repellent Barrier',
      badge: 'Hydro-Shield',
      description: 'DWR-treated weave resists blood, saline, and clinical fluid splashes while staying soft on skin.',
      metric: 'Antimicrobial Finish',
    },
    {
      title: '4-Way Comfort Stretch',
      badge: 'FlexWeave',
      description: 'Ergonomic bi-directional stretch engineered for unrestricted movement in OT and ICU wards.',
      metric: '210 GSM Twill',
    },
    {
      title: 'Autoclave & High-Temp Wash',
      badge: 'ColorLock',
      description: 'Vat-dyed fibers retain color fastness and seam strength through repeated 60°C+ industrial sanitizing.',
      metric: '100+ Wash Cycles',
    },
    {
      title: 'Triple-Stitched Stress Points',
      badge: 'ProSeam',
      description: 'Reinforced pocket bar-tacks and double-needle seams carry clinical tools without tearing.',
      metric: 'Factory QC Certified',
    },
  ],
};

const defaultFaqSettings = {
  eyebrow: 'Healthcare Procurement & Support',
  title: 'Frequently Asked Questions',
  subtitle: 'Everything doctors, clinics, and hospital procurement teams need to know about ANR Hospital Garments.',
  shippingPerks: [
    { title: 'PAN INDIA', description: 'Pan-India express dispatch across hospitals and clinics.' },
    { title: 'Direct Bangalore Manufacturing', description: 'Factory-direct pricing with strict biomedical hygiene packing.' },
    { title: 'GST Input Tax Invoices', description: 'Compliant HSN tax invoices issued for every clinic and hospital order.' },
    { title: 'Pre-Shipment Cancellation', description: 'Full cancellation refund anytime before courier dispatch.' },
  ],
  items: [
    {
      category: 'Products & Sizing',
      q: 'What fabric GSM do ANR scrub suits and lab coats use?',
      a: 'Our scrub suits use breathable 180-210 GSM poly-viscose and cotton-rich clinical twill engineered for humid Indian wards, while doctor lab coats use crisp 220+ GSM medical suiting.',
    },
    {
      category: 'Products & Sizing',
      q: 'Can I order custom name or hospital crest embroidery?',
      a: 'Yes. On any product detail page you can add doctor name embroidery, department text, or upload your hospital logo for computerized Tajima stitching.',
    },
    {
      category: 'Bulk & Hospital Procurement',
      q: 'What is the minimum order quantity for bulk hospital pricing?',
      a: 'Tiered institutional discounts start automatically at 25+ uniforms, with deeper brackets at 100+ and 500+ units.',
    },
    {
      category: 'Bulk & Hospital Procurement',
      q: 'Do you provide GST tax invoices for Input Tax Credit (ITC)?',
      a: 'Yes. Enter your hospital or clinic 15-digit GSTIN during checkout or bulk enquiry to receive a compliant GST invoice.',
    },
    {
      category: 'Shipping & Sanitary Policy',
      q: 'How long does dispatch take across India?',
      a: 'Standard unembroidered uniforms dispatch within 24-48 business hours from our Bangalore center; custom embroidered sets dispatch within 3-5 business days.',
    },
    {
      category: 'Shipping & Sanitary Policy',
      q: 'Can I cancel or return a medical uniform order?',
      a: 'You may cancel anytime prior to dispatch from My Account -> Orders for a full refund. Once delivered, uniforms are non-returnable to uphold hospital sanitary and infection-control standards (defective items are replaced within 48 hours of delivery).',
    },
  ],
};

const defaultInstitutionsSettings = {
  title: 'Trusted by Clinical Teams Across India',
  institutions: [
    { name: 'Multi-Specialty Hospitals', city: 'Bengaluru & Pan-India', category: 'Surgical & ICU Scrubs' },
    { name: 'Medical Colleges & Teaching Hospitals', city: 'Karnataka & South India', category: 'Resident Doctor Aprons' },
    { name: 'Diagnostic & Pathology Networks', city: 'Metro Hubs', category: 'Lab Coats & Underscrubs' },
    { name: 'Dental & Specialty Clinics', city: 'Tier 1 & Tier 2 Cities', category: 'Custom Embroidered Sets' },
  ],
};

const defaultBulkTiersSettings = {
  tiers: [
    { id: 'tier-1', minQty: 25, maxQty: 99, discountPercent: 10, label: 'Tier 1 (Clinics & Small Teams)' },
    { id: 'tier-2', minQty: 100, maxQty: 499, discountPercent: 15, label: 'Tier 2 (Hospitals & Nursing Homes)' },
    { id: 'tier-3', minQty: 500, maxQty: null, discountPercent: 20, label: 'Tier 3 (Enterprise Hospital Chains)' },
  ],
};

/**
 * Validates and sanitizes the about page site settings.
 * Removes all legacy/unused fields so only valid website data is stored in DB.
 */
const validateAboutSettings = (input) => {
  if (!input || typeof input !== 'object') {
    return { valid: false, message: 'Settings payload must be a valid JSON object' };
  }

  // 1. Hero validation
  if (!input.hero || typeof input.hero !== 'object') {
    return { valid: false, message: 'Hero section data is required' };
  }
  const heroTitle = String(input.hero.title || '').trim();
  const heroText = String(input.hero.text || '').trim();
  if (!heroTitle) {
    return { valid: false, message: 'Hero title is required' };
  }
  if (!heroText) {
    return { valid: false, message: 'Hero description text is required' };
  }

  // Hang tags validation
  let tags = [];
  if (Array.isArray(input.hero.tags)) {
    tags = input.hero.tags.map(t => ({
      kicker: String(t.kicker || '').trim(),
      title: String(t.title || '').trim(),
      foot: String(t.foot || '').trim(),
    })).filter(t => t.title || t.kicker);
  }

  // 2. Who We Are validation
  if (!input.who || typeof input.who !== 'object') {
    return { valid: false, message: 'Who We Are section data is required' };
  }
  const whoTitle = String(input.who.title || '').trim();
  const whoText = String(input.who.text || '').trim();
  if (!whoTitle) {
    return { valid: false, message: 'Who We Are section title is required' };
  }
  if (!whoText) {
    return { valid: false, message: 'Who We Are description text is required' };
  }
  const whatWeMakeTitle = String(input.who.whatWeMakeTitle || '').trim() || defaultAboutSettings.who.whatWeMakeTitle;
  const whatWeMakeItems = Array.isArray(input.who.whatWeMakeItems)
    ? input.who.whatWeMakeItems
        .map((item) => ({
          name: String(item?.name || '').trim(),
          href: String(item?.href || '').trim(),
        }))
        .filter((item) => item.name)
    : defaultAboutSettings.who.whatWeMakeItems;
  const pillars = Array.isArray(input.who.pillars)
    ? input.who.pillars
        .map((p) => ({
          title: String(p?.title || '').trim(),
          sub: String(p?.sub || '').trim(),
          icon: String(p?.icon || 'shield').trim() || 'shield',
        }))
        .filter((p) => p.title)
    : defaultAboutSettings.who.pillars;

  // 3. Fabrics validation
  const fabricsEyebrow = String(input.fabrics?.eyebrow || '').trim() || defaultAboutSettings.fabrics.eyebrow;
  const fabricsTitle = String(input.fabrics?.title || '').trim() || defaultAboutSettings.fabrics.title;
  const fabricsText = String(input.fabrics?.text || '').trim();
  const fabricList = Array.isArray(input.fabrics?.list)
    ? input.fabrics.list.map(f => String(f || '').trim()).filter(Boolean)
    : defaultAboutSettings.fabrics.list;

  // 4. Mission validation
  const mission = String(input.mission || '').trim();
  if (!mission) {
    return { valid: false, message: 'Mission statement is required' };
  }
  const missionTitle = String(input.missionTitle || '').trim() || defaultAboutSettings.missionTitle;
  const valuesTitle = String(input.valuesTitle || '').trim() || defaultAboutSettings.valuesTitle;
  const values = Array.isArray(input.values)
    ? input.values.map(v => String(v || '').trim()).filter(Boolean)
    : defaultAboutSettings.values;

  const missionImages = {
    main: String(input.missionImages?.main || '').trim(),
    accent: String(input.missionImages?.accent || '').trim(),
  };

  // 5. Contact validation
  const contactEyebrow = String(input.contact?.eyebrow || '').trim() || defaultAboutSettings.contact.eyebrow;
  const contactTitle = String(input.contact?.title || '').trim() || defaultAboutSettings.contact.title;
  const contactText = String(input.contact?.text || '').trim() || defaultAboutSettings.contact.text;
  const contactButton = String(input.contact?.button || '').trim() || defaultAboutSettings.contact.button;
  const contactTo = String(input.contact?.to || '').trim() || defaultAboutSettings.contact.to;

  // 6. Office validation
  const officeLabel = String(input.office?.label || '').trim() || defaultAboutSettings.office.label;
  let address = Array.isArray(input.office?.address)
    ? input.office.address.map(a => String(a || '').trim()).filter(Boolean)
    : (typeof input.office?.address === 'string'
      ? input.office.address.split('\n').map(a => a.trim()).filter(Boolean)
      : defaultAboutSettings.office.address);

  const rawPhone = String(input.office?.phone || '').trim();
  const phone = rawPhone ? rawPhone.replace(/\D/g, '') : '';
  if (rawPhone && !/^\d{10}$/.test(phone)) {
    return { valid: false, message: 'Office Direct Phone Line must be a valid 10-digit number' };
  }
  const email = String(input.office?.email || '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, message: 'Office Inquiries Email must be a valid email address' };
  }
  const mapsUrl = String(input.office?.mapsUrl || '').trim();

  // Construct cleansed payload — exactly matches website contents
  const cleanData = {
    hero: {
      eyebrow: String(input.hero.eyebrow || '').trim() || defaultAboutSettings.hero.eyebrow,
      title: heroTitle,
      text: heroText,
      imageUrl: input.hero.imageUrl ? String(input.hero.imageUrl).trim() : '',
      tags: tags.length ? tags : defaultAboutSettings.hero.tags,
    },
    who: {
      eyebrow: String(input.who.eyebrow || '').trim() || defaultAboutSettings.who.eyebrow,
      title: whoTitle,
      text: whoText,
      imageUrl: input.who.imageUrl ? String(input.who.imageUrl).trim() : '',
      insetImageUrl: input.who.insetImageUrl ? String(input.who.insetImageUrl).trim() : '',
      whatWeMakeTitle,
      whatWeMakeItems: whatWeMakeItems.length ? whatWeMakeItems : defaultAboutSettings.who.whatWeMakeItems,
      pillars: pillars.length ? pillars : defaultAboutSettings.who.pillars,
    },
    fabrics: {
      eyebrow: fabricsEyebrow,
      title: fabricsTitle,
      text: fabricsText,
      list: fabricList,
    },
    mission,
    missionTitle,
    valuesTitle,
    values,
    missionImages,
    contact: {
      eyebrow: contactEyebrow,
      title: contactTitle,
      text: contactText,
      button: contactButton,
      to: contactTo,
    },
    office: {
      label: officeLabel,
      address,
      phone,
      email,
      mapsUrl,
    },
  };

  return { valid: true, cleanData };
};

const getSetting = async (req, res) => {
  try {
    const { key } = req.params;
    const setting = await SiteSetting.findOne({ where: { key } });
    if (!setting) {
      if (key === 'about') {
        try {
          await SiteSetting.create({ key: 'about', value: JSON.stringify(defaultAboutSettings) });
        } catch (seedErr) {
          console.warn('Auto-seed SiteSetting[about] failed:', seedErr.message);
        }
        return res.json({ success: true, key, data: defaultAboutSettings });
      }
      if (key === 'otp_threshold' || key === 'security') {
        return res.json({ success: true, key, data: defaultOtpSettings });
      }
      if (key === 'inventory') {
        return res.json({ success: true, key, data: defaultInventorySettings });
      }
      if (key === 'tax' || key === 'gst') {
        return res.json({ success: true, key, data: defaultTaxSettings });
      }
      if (key === 'embroidery') {
        return res.json({ success: true, key, data: defaultEmbroiderySettings });
      }
      if (key === 'embroidery_icons') {
        return res.json({ success: true, key, data: { icons: [] } });
      }
      if (key === 'payment') {
        return res.json({ success: true, key, data: defaultPaymentSettings });
      }
      if (key === 'bulk_tiers') {
        return res.json({ success: true, key, data: defaultBulkTiersSettings });
      }
      if (key === 'storefront') {
        return res.json({ success: true, key, data: defaultStorefrontSettings });
      }
      if (key === 'faqs') {
        return res.json({ success: true, key, data: defaultFaqSettings });
      }
      if (key === 'social_links') {
        return res.json({ success: true, key, data: defaultSocialLinksSettings });
      }
      if (key === 'fabric_features') {
        return res.json({ success: true, key, data: defaultFabricFeaturesSettings });
      }
      if (key === 'institutions') {
        return res.json({ success: true, key, data: defaultInstitutionsSettings });
      }
      if (POLICY_DEFAULTS[key]) {
        return res.json({ success: true, key, data: POLICY_DEFAULTS[key] });
      }
      return res.json({ success: true, key, data: {} });
    }

    let parsed = {};
    try {
      parsed = JSON.parse(setting.value);
    } catch {
      parsed = {};
    }

    if (key === 'about') {
      // The row may still hold the placeholder copy of an unrelated clothing brand that
      // earlier versions auto-seeded. Nobody wrote that for this store, so swap it out.
      if (isLegacyAboutSeed(parsed)) {
        parsed = {};
        try {
          await setting.update({ value: JSON.stringify(defaultAboutSettings) });
        } catch (legacyErr) {
          console.warn('Replacing legacy SiteSetting[about] failed:', legacyErr.message);
        }
      }
      const merged = {
        hero: { ...defaultAboutSettings.hero, ...(parsed.hero || {}) },
        who: { ...defaultAboutSettings.who, ...(parsed.who || {}) },
        fabrics: { ...defaultAboutSettings.fabrics, ...(parsed.fabrics || {}) },
        mission: parsed.mission || defaultAboutSettings.mission,
        missionTitle: parsed.missionTitle || defaultAboutSettings.missionTitle,
        valuesTitle: parsed.valuesTitle || defaultAboutSettings.valuesTitle,
        values: parsed.values?.length ? parsed.values : defaultAboutSettings.values,
        missionImages: { ...defaultAboutSettings.missionImages, ...(parsed.missionImages || {}) },
        contact: { ...defaultAboutSettings.contact, ...(parsed.contact || {}) },
        bulkSection: {
          ...defaultAboutSettings.bulkSection,
          ...(parsed.bulkSection || {}),
          steps: Array.isArray(parsed.bulkSection?.steps) && parsed.bulkSection.steps.length
            ? parsed.bulkSection.steps
            : defaultAboutSettings.bulkSection.steps,
        },
        office: { ...defaultAboutSettings.office, ...(parsed.office || {}) },
      };
      return res.json({ success: true, key, data: merged });
    }

    if (key === 'otp_threshold' || key === 'security') {
      return res.json({ success: true, key, data: { ...defaultOtpSettings, ...parsed } });
    }
    if (key === 'tax' || key === 'gst') {
      return res.json({ success: true, key, data: { ...defaultTaxSettings, ...parsed } });
    }
    if (key === 'embroidery') {
      return res.json({ success: true, key, data: { ...defaultEmbroiderySettings, ...parsed } });
    }
    if (key === 'embroidery_icons') {
      return res.json({ success: true, key, data: { icons: cleanIconList(parsed.icons) } });
    }
    if (key === 'payment') {
      return res.json({ success: true, key, data: { ...defaultPaymentSettings, ...parsed } });
    }
    if (key === 'bulk_tiers') {
      return res.json({ success: true, key, data: { ...defaultBulkTiersSettings, ...parsed } });
    }
    if (key === 'storefront') {
      return res.json({ success: true, key, data: { ...defaultStorefrontSettings, ...parsed } });
    }
    if (key === 'faqs') {
      return res.json({ success: true, key, data: { ...defaultFaqSettings, ...parsed } });
    }
    if (key === 'fabric_features') {
      return res.json({ success: true, key, data: { ...defaultFabricFeaturesSettings, ...parsed } });
    }
    if (key === 'institutions') {
      return res.json({ success: true, key, data: { ...defaultInstitutionsSettings, ...parsed } });
    }
    if (key === 'social_links') {
      return res.json({
        success: true,
        key,
        data: {
          links: Array.isArray(parsed.links) ? parsed.links : defaultSocialLinksSettings.links,
        },
      });
    }
    return res.json({ success: true, key, data: parsed });
  } catch (err) {
    console.error('getSetting error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const updateSetting = async (req, res) => {
  try {
    const { key } = req.params;
    let data = {};
    
    if (req.body.data) {
      try {
        data = typeof req.body.data === 'string' ? JSON.parse(req.body.data) : req.body.data;
      } catch (e) {
        return res.status(400).json({ success: false, message: 'Invalid JSON payload in data field' });
      }
    } else {
      data = req.body;
    }

    let toSave = data;

    if (key === 'about') {
      const valResult = validateAboutSettings(data);
      if (!valResult.valid) {
        return res.status(400).json({ success: false, message: valResult.message });
      }
      toSave = valResult.cleanData;

      // Handle multi-image file uploads
      if (req.files && Array.isArray(req.files)) {
        const heroFile = req.files.find(f => f.fieldname === 'heroImage');
        if (heroFile) {
          if (!toSave.hero) toSave.hero = {};
          toSave.hero.imageUrl = `/uploads/settings/${heroFile.filename}`;
        }
        const whoFile = req.files.find(f => f.fieldname === 'whoImage' || f.fieldname === 'image');
        if (whoFile) {
          toSave.who.imageUrl = `/uploads/settings/${whoFile.filename}`;
        }
        const whoInsetFile = req.files.find(f => f.fieldname === 'whoInsetImage');
        if (whoInsetFile) {
          toSave.who.insetImageUrl = `/uploads/settings/${whoInsetFile.filename}`;
        }
        const mainFile = req.files.find(f => f.fieldname === 'missionMain');
        if (mainFile) {
          if (!toSave.missionImages) toSave.missionImages = {};
          toSave.missionImages.main = `/uploads/settings/${mainFile.filename}`;
        }
        const accentFile = req.files.find(f => f.fieldname === 'missionAccent');
        if (accentFile) {
          if (!toSave.missionImages) toSave.missionImages = {};
          toSave.missionImages.accent = `/uploads/settings/${accentFile.filename}`;
        }
        const anrCareFile = req.files.find(f => f.fieldname === 'missionAnrCare');
        if (anrCareFile) {
          if (!toSave.missionImages) toSave.missionImages = {};
          toSave.missionImages.anrCare = `/uploads/settings/${anrCareFile.filename}`;
        }
        const inHouseFile = req.files.find(f => f.fieldname === 'missionInHouse');
        if (inHouseFile) {
          if (!toSave.missionImages) toSave.missionImages = {};
          toSave.missionImages.inHouse = `/uploads/settings/${inHouseFile.filename}`;
        }
      } else if (req.file) {
        // Fallback for single file upload
        toSave.who.imageUrl = `/uploads/settings/${req.file.filename}`;
      }
    }

    if (key === 'embroidery') {
      const result = validateEmbroiderySettings(data);
      if (!result.valid) {
        return res.status(400).json({ success: false, message: result.message });
      }
      toSave = result.cleanData;
    }

    if (key === 'embroidery_icons') {
      toSave = { icons: cleanIconList(data && data.icons) };
    }

    if (key === 'payment') {
      const minCod = Number(data?.codMinimumOrder ?? 0);
      const maxCod = Number(data?.codMaximumOrder ?? 50000);
      if (!Number.isFinite(minCod) || minCod < 0 || !Number.isFinite(maxCod) || maxCod < 0) {
        return res.status(400).json({ success: false, message: 'COD minimum and maximum amounts cannot be negative' });
      }
      if (maxCod > 0 && maxCod < minCod) {
        return res.status(400).json({ success: false, message: 'Maximum COD amount cannot be less than minimum COD amount' });
      }
    }

    if (key === 'inventory') {
      const threshold = Number(data?.globalLowStockThreshold ?? 10);
      if (!Number.isInteger(threshold) || threshold < 0) {
        return res.status(400).json({ success: false, message: 'Global low stock threshold must be a whole number of 0 or more' });
      }
    }

    if (key === 'bulk_tiers' && Array.isArray(data?.tiers)) {
      for (let i = 0; i < data.tiers.length; i++) {
        const t = data.tiers[i] || {};
        const minQty = Number(t.minQty);
        const maxQty = t.maxQty ? Number(t.maxQty) : null;
        const pct = Number(t.discountPercent);
        if (!Number.isInteger(minQty) || minQty < 1) {
          return res.status(400).json({ success: false, message: `Tier ${i + 1}: Min Qty must be at least 1` });
        }
        if (maxQty !== null && (!Number.isInteger(maxQty) || maxQty < minQty)) {
          return res.status(400).json({ success: false, message: `Tier ${i + 1}: Max Qty must be >= Min Qty` });
        }
        if (!Number.isFinite(pct) || pct < 1 || pct > 90) {
          return res.status(400).json({ success: false, message: `Tier ${i + 1}: Discount must be between 1% and 90%` });
        }
      }
    }

    const valueStr = JSON.stringify(toSave);
    let setting = await SiteSetting.findOne({ where: { key } });
    if (setting) {
      await setting.update({ value: valueStr });
    } else {
      setting = await SiteSetting.create({ key, value: valueStr });
    }

    return res.json({ success: true, key, data: toSave });
  } catch (err) {
    console.error('updateSetting error:', err);
    return res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

const subscribeNewsletter = async (req, res) => {
  return res.json({ success: true, message: 'Thank you!' });
};

module.exports = {
  getSetting,
  updateSetting,
  subscribeNewsletter,
  addEmbroideryIcon,
  updateEmbroideryIcon,
  deleteEmbroideryIcon,
  uploadSocialIcon,
};
