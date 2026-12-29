import { parseProductVariants, selectionFromVariant } from './variantResolver.js';

export function wishlistOptions(product) {
  if (!product) return [];
  const variants = product.variants || [];
  const defs = parseProductVariants(variants);
  return (variants.length ? variants : [null]).map(v => {
    const attrs = v ? selectionFromVariant(v, defs) : {};
    const color = attrs.color || attrs.colour || product.colors?.[0]?.name || product.colors?.[0] || 'Default';
    const top = attrs['top size'] || attrs.topsize;
    const bottom = attrs['bottom size'] || attrs.bottomsize;
    const size = top && bottom ? `Top: ${top} | Bottom: ${bottom}` : attrs.size || (!v && product.sizes?.[0]) || 'Standard';
    const extra = defs.filter(d => attrs[d.key] && !['color', 'colour', 'size', 'top size', 'bottom size', 'topsize', 'bottomsize'].includes(d.key));
    const pocket = extra.map(d => ['pocket style', 'pocket', 'pockets', 'pocket configuration'].includes(d.key)
      ? attrs[d.key] : `${d.label}: ${attrs[d.key]}`).join(' • ');
    return {
      key: String(v?.id ?? 'base'),
      label: defs.filter(d => attrs[d.key]).map(d => `${d.label}: ${attrs[d.key]}`).join(' · ') || v?.sku || (v ? `Option #${v.id}` : [color, size].join(' · ')),
      color, size, pocket,
      product: {
        ...product, variantId: v?.id ?? null, variantAttributes: attrs,
        stock: v ? Number(v.stock ?? 0) : Number(product.stock),
        price: Number(v?.price ?? product.price),
        originalPrice: Number(v?.mrp) > 0 ? v.mrp : product.originalPrice,
        image: v?.image || product.image, sku: v?.sku || product.sku,
        gstRate: v?.gstRate || product.gstRate,
      },
    };
  });
}

export function remainingStock(cart, product) {
  return cart.reduce((left, line) =>
    String(line.id) === String(product.id) && String(line.variantId ?? '') === String(product.variantId ?? '')
      ? left - Number(line.quantity) : left, product.stock);
}
