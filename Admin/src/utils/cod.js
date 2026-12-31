export function codStage(p) {
  if (p.status === 'REFUNDED') return 'Refunded';
  if (p.deliveryStage) return p.deliveryStage;
  if (p.orderStatus === 'DELIVERED') {
    if (p.status === 'PAID') return 'Paid';
    if (p.status === 'UNPAID') return 'Ready to collect';
  }
  if (['CANCELLED','EXPIRED'].includes(p.orderStatus)) return 'Not applicable';
  return p.status === 'UNPAID' ? 'Awaiting delivery' : p.status;
}

export function codActions(p) {
  const stage = codStage(p);
  const actions = [];
  if (p.orderStatus === 'DELIVERED' && p.status === 'PAID' && !p.receipt?.collectedAt) actions.push('history');
  if (stage === 'Ready to collect') actions.push('collect');
  if (p.orderStatus === 'DELIVERED' && p.status === 'PAID') actions.push('refund');
  if (p.orderStatus === 'REFUNDED' && p.inventoryProcessed) actions.push('verify');
  if (['SHIPPED','OUT_FOR_DELIVERY'].includes(p.orderStatus) && p.status === 'UNPAID') {
    if (stage === 'RTO') actions.push('verify');
    else actions.push(stage === 'Delivery failed' ? 'retry' : 'fail','return');
  }
  return actions;
}

export function codExportRow(p) {
  const {collect, refund, delivery} = p.events || {};
  const receipt = p.receipt;
  return {
    'Order ID':p.orderNo, Customer:p.customerName, 'Order date':p.date, 'Order status':p.orderStatus,
    'Payment status':p.status, 'COD Collection Status':codStage(p), Currency:p.currency, 'Order amount':p.amount,
    AWB:p.awb, Courier:collect?.partner || p.courierName, Agent:collect?.agent, Method:collect?.method,
    'Collected amount':receipt?.collectedAt ? Number(receipt.amount) : undefined,
    'Collection confirmed by':receipt?.collectedBy, 'Collected at':receipt?.collectedAt,
    'Reference ID':collect?.reference, 'Collection notes':collect?.notes,
    'Refund reference':refund?.reference,'Refund confirmed by':refund?.actor,'Refund recorded at':refund?.recordedAt,
    'Delivery action':delivery?.action,'Delivery notes':delivery?.reason,'Delivery confirmed by':delivery?.actor
  };
}
