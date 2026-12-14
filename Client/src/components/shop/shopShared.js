export const normalizeSlug = (val = '') =>
  String(val || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export const HEADING = 'text-sm font-bold uppercase tracking-[0.15em] text-slate-600';

export const PRICE_STEP = 50;
