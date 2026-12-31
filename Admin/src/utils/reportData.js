const isCod = order => /\bcod\b|cash[ _-]+on[ _-]+delivery/i.test(order.paymentMethod || '');

export function resolvePaymentStatus(order) {
  const payment = String(order.paymentStatus || '').toUpperCase();
  if (order.status === 'REFUNDED' || payment === 'REFUNDED') return 'REFUNDED';
  if (payment === 'PARTIALLY_REFUNDED') return payment;
  if (isCod(order)) return payment || 'UNPAID';
  return payment || (order.status === 'PAID' ? 'PAID' : 'UNPAID');
}

export function countsAsRevenue(order) {
  if (['REFUNDED', 'CANCELLED', 'EXPIRED', 'PAYMENT_RECEIVED_STOCK_FAILED'].includes(order.status)) return false;
  const payment = resolvePaymentStatus(order);
  return payment === 'PAID';
}

export const orderStage = status =>
  ['PAID', 'PENDING'].includes(status) ? 'NEW ORDER' : (status || 'UNKNOWN').replaceAll('_', ' ');

export function stockRows(products) {
  return products.flatMap(product => {
    // Product stock may mirror its variants. Count only the sellable rows.
    const items = product.variants?.length ? product.variants : [product];
    return items.map(item => {
      const stock = Number(item.stock ?? 0);
      const threshold = Number(item.lowStockThreshold ?? product.lowStockThreshold ?? 10);
      const options = Object.entries(item.attributes || {});
      const option = pattern => options.find(([key]) => pattern.test(key.trim()))?.[1];
      return {
        id: product.id + ':' + item.id, name: product.name, sku: item.sku || '-',
        category: product.category?.name || '-', subcategory: product.subcategory?.name || '-',
        color: option(/^colou?r$/i) || item.colorHex || '-', size: option(/^size$/i) || '-',
        stock, threshold,
        status: stock <= 0 ? 'Out of stock' : stock <= threshold ? 'Low stock' : 'In stock'
      };
    });
  });
}

export const stockColumns = {
  name: 'Product', sku: 'SKU', category: 'Category', subcategory: 'Subcategory', color: 'Color', size: 'Size',
  stock: 'Units', threshold: 'Low stock limit', status: 'Stock status'
};

export function orderDetails(order) {
  const units = (order.items || []).reduce((sum, item) => sum + Number(item.quantity), 0);
  const paymentType = isCod(order) ? 'COD'
    : /razorpay|online|prepaid|upi|card|net.?banking|wallet/i.test(order.paymentMethod || '') ? 'Prepaid' : 'Unknown';
  const status = resolvePaymentStatus(order);
  return {
    units: units > 0 ? units : null,
    paymentType,
    paymentStatus: status
  };
}
