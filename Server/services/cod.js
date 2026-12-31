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

function receiptError(order, receipt) {
  if (!isCod(order.paymentMethod) || order.status !== 'DELIVERED') return 'Only delivered COD orders qualify.';
  return order.paymentStatus !== 'UNPAID' || receipt ? 'Collection is already recorded or unavailable.' : null;
}

module.exports = { isCod, paymentError, receiptError };

function requireValue(ok, message) {
  if (!ok) throw Object.assign(new Error(message), { codValidation: true });
}

function text(value, name, max = 100) {
  const s = typeof value === 'string' ? value.trim() : '';
  requireValue(s && s.length <= max, 'Enter ' + name + ' (up to ' + max + ' characters).');
  return s;
}

function cents(value) {
  requireValue(/^\d{1,10}(\.\d{1,2})?$/.test(String(value)), 'Enter a non-negative amount with up to two decimal places.');
  return Math.round(Number(value) * 100);
}

function eventTime(value, earliest) {
  const date = new Date(value);
  requireValue(typeof value === 'string' && date <= new Date() && date >= new Date(earliest || 0),
    'Check the event time. It must follow the previous event and cannot be in the future.');
  return date;
}

function deliveryStage(order) {
  if (!isCod(order.paymentMethod)) return null;
  const status = order.shipmentStatus || '';
  if (status === 'RETURN_VERIFIED') return 'Returned';
  if (!['SHIPPED','OUT_FOR_DELIVERY'].includes(order.status)) return null;
  if (/RTO|RETURN TO ORIGIN|RETURNED/i.test(status)) return 'RTO';
  if (/UNDELIVERED|FAILED|UNSUCCESSFUL|NDR\b|NOT DELIVERED|LOST|DAMAGED/i.test(status)) return 'Delivery failed';
  return null;
}

function paymentDetails(order, body, historical = false) {
  const total = cents(order.totalAmount);
  requireValue(cents(body.amount) === total, 'Order amount changed. Refresh the order.');
  const notes = body.notes?.trim?.() ? text(body.notes,'remarks',500) : '';
  requireValue(cents(body.collected) === total, 'Only full collection can be confirmed. Verify the amount.');
  requireValue(['Cash','UPI'].includes(body.method), 'Select Cash or UPI.');
  return { method: body.method,
    reference: body.reference?.trim?.() ? text(body.reference,'reference ID',100) : '',
    agent: historical || body.agent?.trim?.() ? text(body.agent,'delivery agent') : '',
    partner: historical || body.partner?.trim?.() ? text(body.partner,'delivery partner',120) : '',
    collectedAt: eventTime(body.time,order.createdAt), notes };
}

Object.assign(module.exports, { requireValue, text, deliveryStage, paymentDetails });
