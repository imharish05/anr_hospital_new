const test = require('node:test');
const assert = require('node:assert/strict');
const { customerCancelUntil, hasCustomization } = require('./orderPolicy');

const plain = { product: { customEmbroidery: { enabled: true } }, embroidery: null };
const order = { status: 'PROCESSING', createdAt: new Date(0), items: [plain] };

test('plain orders remain eligible up to, but excluding, 24 hours', () => {
  assert.equal(customerCancelUntil(order, 86399999), 86400000);
  assert.equal(customerCancelUntil(order, 86400000), null);
  assert.equal(customerCancelUntil(order, 86400001), null);
});

test('dispatch and terminal states override time remaining', () => {
  for (const state of [{ status: 'SHIPPED' }, { status: 'DELIVERED' }, { status: 'CANCELLED' },
    { shippedAt: new Date() }, { shipmentStatus: 'In Transit' }, { statusTimeline: { SHIPPED: 'earlier' } }]) {
    assert.equal(customerCancelUntil({ ...order, ...state }, 100), null);
  }
});

test('only selected embroidery blocks COD and cancellation for the whole cart', () => {
  assert.equal([plain].some(hasCustomization), false);
  for (const item of [{ embroidery: { name: 'J', price: 0 } },
    { selectedVariant: JSON.stringify({ customEmbroidery: { scope: 'bundle' } }) },
    { embroidery: JSON.stringify({ scope: 'bottom' }) }]) {
    const items = [plain, item];
    assert.equal(items.some(hasCustomization), true);
    assert.equal(customerCancelUntil({ ...order, items }, 100), null);
  }
});
