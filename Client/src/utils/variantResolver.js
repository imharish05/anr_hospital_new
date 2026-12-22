/**
 * Dynamic Product Variant & Attribute Resolver
 *
 * - Parses product.variants dynamically without hardcoded attribute names/values.
 * - Performs case-insensitive key & value matching.
 * - Determines availability strictly by existence in product.variants (never by stock).
 * - Resolves invalid combinations via automatic fallback to the first matching variant.
 */

const SIZE_ORDER = [
  'XS', 'S', 'SMALL', 'M', 'MEDIUM', 'L', 'LARGE',
  'XL', '2XL', 'XXL', '3XL', '4XL', '5XL', 'FREE SIZE'
];

export const normText = (val) => String(val ?? '').trim().toLowerCase();

/**
 * Extract normalized { keyLower -> { keyLabel, value } } map from a variant's attributes.
 */
export const getVariantAttributesMap = (variant) => {
  const map = new Map();
  if (!variant || typeof variant !== 'object') return map;

  let rawAttrs = variant.attributes;
  if (typeof rawAttrs === 'string') {
    try {
      rawAttrs = JSON.parse(rawAttrs);
    } catch {
      rawAttrs = {};
    }
  }

  if (rawAttrs && typeof rawAttrs === 'object' && !Array.isArray(rawAttrs)) {
    Object.entries(rawAttrs).forEach(([rawKey, rawVal]) => {
      const cleanKey = String(rawKey ?? '').trim();
      const keyLower = normText(cleanKey);
      if (!keyLower || keyLower === 'hex' || keyLower === 'colorhex') return;
      const cleanVal = rawVal == null ? '' : String(rawVal).trim();
      if (!cleanVal) return;
      if (!map.has(keyLower)) {
        map.set(keyLower, { keyLabel: cleanKey, value: cleanVal });
      }
    });
  }

  // If variant has colorHex but no explicit Color attribute, expose Color fallback
  if (!map.has('color') && !map.has('colour') && variant.colorHex) {
    map.set('color', { keyLabel: 'Color', value: String(variant.colorHex).trim() });
  }

  return map;
};

const formatDisplayLabel = (rawKey) => {
  const text = String(rawKey ?? '').trim();
  if (!text) return '';
  return text
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
};

const isSizeLikeKey = (keyLower) =>
  keyLower === 'size' || keyLower === 'top size' || keyLower === 'bottom size' || keyLower === 'topsize' || keyLower === 'bottomsize';

const sortAttributeValues = (keyLower, values) => {
  if (!isSizeLikeKey(keyLower)) return values;
  return [...values].sort((a, b) => {
    const idxA = SIZE_ORDER.indexOf(String(a).trim().toUpperCase());
    const idxB = SIZE_ORDER.indexOf(String(b).trim().toUpperCase());
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return String(a).localeCompare(String(b));
  });
};

/**
 * Dynamically parse all unique attribute keys and values from product.variants.
 * Preserves original variant & key order; deduplicates keys & values case-insensitively.
 */
export const parseProductVariants = (variants = []) => {
  const list = Array.isArray(variants) ? variants : [];
  const attrMap = new Map(); // keyLower -> { key, label, values: [], valueNorms: Set }

  list.forEach((v) => {
    const vAttrs = getVariantAttributesMap(v);
    vAttrs.forEach(({ keyLabel, value }, keyLower) => {
      if (!attrMap.has(keyLower)) {
        attrMap.set(keyLower, {
          key: keyLower,
          label: formatDisplayLabel(keyLabel),
          values: [],
          valueNorms: new Set(),
        });
      }
      const entry = attrMap.get(keyLower);
      const valNorm = normText(value);
      if (!entry.valueNorms.has(valNorm)) {
        entry.valueNorms.add(valNorm);
        entry.values.push(value);
      }
    });
  });

  return Array.from(attrMap.values()).map(({ key, label, values }) => ({
    key,
    label,
    values: sortAttributeValues(key, values),
  }));
};

/**
 * Build a plain { [keyLower]: displayValue } selection object from a variant.
 */
export const selectionFromVariant = (variant, attributeDefs = []) => {
  const vMap = getVariantAttributesMap(variant);
  const selection = {};

  attributeDefs.forEach((def) => {
    const found = vMap.get(def.key);
    if (found) {
      const canonical = def.values.find((val) => normText(val) === normText(found.value));
      selection[def.key] = canonical || found.value;
    }
  });

  // Include any extra keys on the variant not in attributeDefs
  vMap.forEach(({ value }, keyLower) => {
    if (!(keyLower in selection)) {
      selection[keyLower] = value;
    }
  });

  return selection;
};

/**
 * Check if a variant matches all non-empty entries in a selection object (case-insensitive).
 */
export const variantMatchesSelection = (variant, selection = {}) => {
  const vMap = getVariantAttributesMap(variant);
  for (const [key, wantedVal] of Object.entries(selection)) {
    if (wantedVal == null || wantedVal === '') continue;
    const found = vMap.get(normText(key));
    if (!found || normText(found.value) !== normText(wantedVal)) {
      return false;
    }
  }
  return true;
};

/**
 * Resolve initial variant from URL query params (?variant= or ?variantId=),
 * falling back to the first variant in product.variants.
 */
export const resolveInitialVariant = (variants = [], urlVariantId = null, attributeDefs = null) => {
  const list = Array.isArray(variants) ? variants : [];
  if (list.length === 0) return { variant: null, selection: {} };

  const defs = attributeDefs || parseProductVariants(list);
  let chosen = null;

  if (urlVariantId != null && String(urlVariantId).trim() !== '') {
    const targetId = String(urlVariantId).trim();
    chosen = list.find((v) => String(v.id) === targetId) || null;
  }

  if (!chosen) {
    chosen = list[0];
  }

  return {
    variant: chosen,
    selection: selectionFromVariant(chosen, defs),
  };
};

/**
 * Resolve an attribute click:
 * 1. If exact combination exists in product.variants, select it.
 * 2. Otherwise find the first variant in product.variants matching the newly selected attribute
 *    and automatically switch any conflicting attributes to match that variant.
 */
export const resolveAttributeSelection = (
  variants = [],
  currentSelection = {},
  changedKey,
  changedValue,
  attributeDefs = null
) => {
  const list = Array.isArray(variants) ? variants : [];
  if (list.length === 0) {
    return {
      variant: null,
      selection: { ...currentSelection, [normText(changedKey)]: changedValue },
      switchedAttributes: [],
    };
  }

  const defs = attributeDefs || parseProductVariants(list);
  const keyLower = normText(changedKey);
  const nextSelection = { ...currentSelection, [keyLower]: changedValue };

  // 1. Exact combination match
  const exactMatch = list.find((v) => variantMatchesSelection(v, nextSelection));
  if (exactMatch) {
    return {
      variant: exactMatch,
      selection: selectionFromVariant(exactMatch, defs),
      switchedAttributes: [],
    };
  }

  // 2. Automatic fallback: pick the variant matching the newly selected attribute
  //    that preserves the most existing attributes (prioritizing color).
  const candidates = list.filter((v) => {
    const vMap = getVariantAttributesMap(v);
    const found = vMap.get(keyLower);
    return found && normText(found.value) === normText(changedValue);
  });

  let fallbackMatch = null;
  if (candidates.length > 0) {
    let bestScore = -1;
    for (const v of candidates) {
      const vMap = getVariantAttributesMap(v);
      let score = 0;
      Object.entries(currentSelection).forEach(([k, prevVal]) => {
        if (k === keyLower || !prevVal) return;
        const found = vMap.get(k);
        if (found && normText(found.value) === normText(prevVal)) {
          score += (k === 'color' || k === 'colour') ? 2 : 1;
        }
      });
      if (score > bestScore) {
        bestScore = score;
        fallbackMatch = v;
      }
    }
  }

  if (fallbackMatch) {
    const resolvedSelection = selectionFromVariant(fallbackMatch, defs);
    const switchedAttributes = [];

    defs.forEach((def) => {
      if (def.key === keyLower) return;
      const prevVal = currentSelection[def.key];
      const nextVal = resolvedSelection[def.key];
      if (prevVal && nextVal && normText(prevVal) !== normText(nextVal)) {
        switchedAttributes.push({
          key: def.key,
          label: def.label,
          from: prevVal,
          to: nextVal,
        });
      }
    });

    return {
      variant: fallbackMatch,
      selection: resolvedSelection,
      switchedAttributes,
    };
  }

  // Should never happen when value was parsed from variants, but safe fallback:
  return {
    variant: list[0],
    selection: selectionFromVariant(list[0], defs),
    switchedAttributes: [],
  };
};

/**
 * Determine UI state for an attribute option: 'selected' | 'available' | 'unavailable'.
 * Availability is determined STRICTLY by existence in product.variants (ignores stock).
 */
export const getAttributeOptionState = (variants = [], currentSelection = {}, attrKey, candidateValue) => {
  const keyLower = normText(attrKey);
  if (normText(currentSelection[keyLower]) === normText(candidateValue)) {
    return 'selected';
  }
  const list = Array.isArray(variants) ? variants : [];
  if (list.length === 0) return 'available';

  const testSelection = { ...currentSelection, [keyLower]: candidateValue };
  const exists = list.some((v) => variantMatchesSelection(v, testSelection));
  return exists ? 'available' : 'unavailable';
};
