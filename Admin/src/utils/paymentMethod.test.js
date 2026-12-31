import test from 'node:test';
import assert from 'node:assert/strict';
import { paymentMethodLabel } from './paymentMethod.js';

test('prepaid labels use the payment instrument when known', () => {
  const online = { method: 'Razorpay Secure Online' };
  for (const [gatewayMethod, name] of [['upi','UPI'], ['card','Card'], ['netbanking','Net Banking']]) {
    assert.equal(paymentMethodLabel({ ...online, gatewayMethod }), 'Prepaid (' + name + ')');
  }
  assert.equal(paymentMethodLabel(online), 'Prepaid');
  assert.equal(paymentMethodLabel({ method: 'Razorpay UPI' }), 'Prepaid (UPI)');
  assert.equal(paymentMethodLabel({ cod: true, method: 'COD', gatewayMethod: 'upi' }), 'COD');
});
