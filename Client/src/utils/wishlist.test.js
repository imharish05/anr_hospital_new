import test from 'node:test';
import assert from 'node:assert/strict';
import { wishlistOptions, remainingStock } from './wishlist.js';

test('variant selection uses current price, stock and attributes', () => {
  const [small, large] = wishlistOptions({ id: 1, price: 100, stock: 20, variants: [
    { id: 2, attributes: { Size: 'S' }, stock: 0 },
    { id: 3, attributes: { Color: 'Blue', Size: 'L', Fit: 'Slim' }, price: 150, stock: 2 },
  ] });
  assert.equal(remainingStock([], small.product), 0);
  assert.equal(large.product.price, 150);
  assert.equal(large.color, 'Blue');
  assert.equal(large.size, 'L');
  assert.equal(large.product.variantAttributes.fit, 'Slim');
  assert.equal(remainingStock([
    { id: 1, variantId: 2, quantity: 5 },
    { id: 1, variantId: '3', quantity: 1 },
    { id: 1, variantId: 3, quantity: 1, embroidery: {} },
  ], large.product), 0);
});

test('missing products and simple products', () => {
  assert.deepEqual(wishlistOptions(null), []);
  const [base] = wishlistOptions({ id: 1, stock: 4, price: 80 });
  assert.equal(base.size, 'Standard');
  assert.equal(remainingStock([{ id: '1', quantity: 2 }], base.product), 2);
});
