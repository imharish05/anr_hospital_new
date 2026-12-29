import { Scissors } from 'lucide-react';

export function variantEntries(raw) {
  let rawAttrs = raw;
  for (let k = 0; k < 4; k++) {
    if (typeof rawAttrs === 'string') {
      try { rawAttrs = JSON.parse(rawAttrs); } catch { break; }
    }
  }
  if (Array.isArray(rawAttrs) && rawAttrs.length > 0) rawAttrs = rawAttrs[0];

  const attrEntries = (rawAttrs && typeof rawAttrs === 'object')
    ? Object.entries(rawAttrs).filter(
        ([k, v]) => v !== undefined && v !== null && v !== '' && !['id', 'sku', 'price', 'stock', 'hex', 'colorhex'].includes(k.toLowerCase())
      )
    : [];
  return attrEntries.length || typeof rawAttrs !== 'string' || rawAttrs === '{}' ? attrEntries : [['Variant',rawAttrs]];
}

export default function VariantBadges({variant, groupOptionKeys = []}) {
  const attrEntries = variantEntries(variant.attributes);
  let embObj = variant.customEmbroidery;
  if (typeof embObj === 'string') {
    try { embObj = JSON.parse(embObj); } catch { embObj = null; }
  }
  const embTop = Boolean(embObj?.top?.enabled);
  const embBottom = Boolean(embObj?.bottom?.enabled);
  const hasEmbroidery = Boolean(embObj && embObj.enabled && (embTop || embBottom));
  const embLabel = embTop && embBottom ? 'Top & Bottom' : embTop ? 'Top' : 'Bottom';

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {attrEntries.length > 0 ? (
        attrEntries.map(([k, v]) => {
          const isColorKey = k.toLowerCase() === 'color' || k.toLowerCase() === 'colour';
          return (
            <span
              key={`${variant.id}-${k}`}
              className="inline-flex max-w-full break-words items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50/90 border border-indigo-200/80 text-[11px] font-semibold text-[#1a175a]"
            >
              {isColorKey && variant.colorHex && (
                <span
                  className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                  style={{ backgroundColor: variant.colorHex }}
                />
              )}
              {k.toLowerCase() === 'variant' ? (
                <span>{String(v)}</span>
              ) : (
                <span>
                  <span className="text-indigo-500 font-medium">{k}:</span>{' '}
                  <strong className="font-bold text-[#1a175a]">{String(v)}</strong>
                </span>
              )}
            </span>
          );
        })
      ) : (
        <span className="italic text-neutral-400">Default Variant</span>
      )}
      {hasEmbroidery && (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-[#1a175a] border border-blue-200">
          <Scissors size={10} /> Embroidery ({embLabel})
        </span>
      )}
      {groupOptionKeys
        .filter((optKey) => !attrEntries.some(([k]) => k.trim().toLowerCase() === optKey.toLowerCase()))
        .map((missingKey) => (
          <span
            key={`${variant.id}-missing-${missingKey}`}
            title={`This variant is missing "${missingKey}". Edit variant to set a value.`}
            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200"
          >
            Missing: {missingKey}
          </span>
        ))}
    </div>
  );
}
