const isCod = method => /\bcod\b|cash[ _-]+on[ _-]+delivery/i.test(String(method || ''));

function paymentError(settings, cod, total) {
  if (!cod) return settings.enableOnline === false ? 'Online payment is disabled.' : null;
  if (settings.enableCod === false) return 'Cash on delivery is disabled.';
  const min = Number(settings.codMinimumOrder ?? 0);
  const max = Number(settings.codMaximumOrder ?? 50000);
  if (total < min) return 'Cash on delivery requires a minimum total of INR ' + min + '.';
  if (max > 0 && total > max) return 'Cash on delivery is available up to INR ' + max + '.';
  return null;
}

function receiptError(order, receipt, settle, reference) {
  if (!isCod(order.paymentMethod) || order.status !== 'DELIVERED') return 'Only delivered COD orders qualify.';
  if (!settle) return order.paymentStatus !== 'UNPAID' || receipt ? 'Collection is already recorded or unavailable.' : null;
  if (order.paymentStatus !== 'PAID') return 'Confirm collection before settlement.';
  if (receipt?.settledAt) return 'Settlement is already recorded.';
  if (!reference || reference.length > 100) return 'Enter a settlement reference of up to 100 characters.';
  return null;
}

module.exports = { isCod, paymentError, receiptError };
