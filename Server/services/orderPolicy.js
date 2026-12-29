const cancellable = new Set(['PENDING', 'PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'PROCESSING']);

function decode(value) {
  while (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { break; }
  }
  return value;
}

function hasCustomization(item) {
  if (!item) return false;
  const selected = decode(item.selectedVariant);
  return [item.embroidery, selected?.customEmbroidery, selected?.embroidery].some(raw => {
    const value = decode(raw);
    return value && typeof value === 'object' && Object.keys(value).length > 0;
  });
}

function customerCancelUntil(order, now = Date.now()) {
  const history = decode(order.statusTimeline);
  if (history?.cancellation?.state === 'PENDING' || history?.cancellation?.state === 'REJECTED') return null;
  if (history?.SHIPPED || history?.DISPATCHED || history?.OUT_FOR_DELIVERY || history?.DELIVERED) return null;
  if (!cancellable.has(String(order.status).toUpperCase()) || order.shippedAt ||
      /^(dispatched|shipped|in.transit|out.for.delivery|delivered|picked.up)$/i.test(order.shipmentStatus) ||
      !order.items?.length || order.items.some(hasCustomization)) return null;
  const deadline = new Date(order.createdAt).getTime() + 86400000;
  return deadline > now ? deadline : null;
}

module.exports = { hasCustomization, customerCancelUntil };
