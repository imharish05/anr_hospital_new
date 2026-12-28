const test = require('node:test');
const assert = require('node:assert/strict');
const { receiptError, paymentError } = require('./cod');
const delivered = { paymentMethod: 'Cash on Delivery (COD)', status: 'DELIVERED', paymentStatus: 'UNPAID' };
const collected = { ...delivered, paymentStatus: 'PAID' };

test('collection requires an unpaid delivered COD order', () => {
  assert.equal(receiptError(delivered, null, false), null);
  for (const order of [collected, { ...delivered, status: 'SHIPPED' }, { ...delivered, paymentMethod: 'Online' }]) {
    assert.ok(receiptError(order, null, false));
  }
  assert.ok(receiptError(delivered, { collectedAt: new Date() }, false));
});

test('settlement requires collection, a reference and no previous settlement', () => {
  assert.ok(receiptError(delivered, null, true, 'ref'));
  assert.ok(receiptError(collected, null, true, ''));
  assert.ok(receiptError(collected, { settledAt: new Date() }, true, 'ref'));
  assert.equal(receiptError(collected, null, true, 'ref'), null);
});

test('payment switches and inclusive COD limits', () => {
  const settings = { codMinimumOrder: 500, codMaximumOrder: 2000 };
  assert.ok(paymentError({ enableCod: false }, true, 1000));
  assert.ok(paymentError({ enableOnline: false }, false, 1000));
  assert.ok(paymentError(settings, true, 499));
  assert.equal(paymentError(settings, true, 500), null);
  assert.equal(paymentError(settings, true, 2000), null);
  assert.ok(paymentError(settings, true, 2001));
  assert.equal(paymentError({ codMaximumOrder: 0 }, true, 999999), null);
});
