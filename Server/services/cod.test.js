const test = require('node:test');
const assert = require('node:assert/strict');
const { receiptError, paymentError } = require('./cod');
const delivered = { paymentMethod: 'Cash on Delivery (COD)', status: 'DELIVERED', paymentStatus: 'UNPAID' };
const collected = { ...delivered, paymentStatus: 'PAID' };

test('collection requires an unpaid delivered COD order', () => {
  assert.equal(receiptError(delivered, null), null);
  for (const order of [collected, { ...delivered, status: 'SHIPPED' }, { ...delivered, paymentMethod: 'Online' }]) {
    assert.ok(receiptError(order, null));
  }
  assert.ok(receiptError(delivered, { collectedAt: new Date() }));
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

const { paymentDetails, deliveryStage } = require('./cod');
const order = { ...delivered, totalAmount:'2000.00', createdAt:'2025-01-01' };
const collection = { amount:2000, collected:'2000', method:'UPI', agent:'Agent', partner:'Courier', time:'2025-01-02T11:00:00Z' };

test('collection requires exact total, method and valid time, with optional courier details', () => {
  assert.equal(paymentDetails(order,collection).agent,'Agent');
  const minimal = {...collection,agent:' ',partner:''};
  assert.equal(paymentDetails(order,minimal).agent,'');
  assert.equal(paymentDetails(order,{...minimal,reference:' 00123 '}).reference,'00123');
  assert.throws(()=>paymentDetails(order,{...minimal,reference:'1'.repeat(101)}));
  assert.throws(()=>paymentDetails(order,minimal,true));
  for (const invalid of [{method:'Credit'},{time:'2024-12-01'},{time:'invalid'},{time:'2999-01-01'},{collected:100},{amount:0}])
    assert.throws(()=>paymentDetails(order,{...collection,...invalid}));
});

test('delivery exceptions are separate from collection', () => {
  const parcel={...order,status:'SHIPPED'};
  assert.equal(deliveryStage({...parcel,shipmentStatus:'UNDELIVERED'}),'Delivery failed');
  assert.equal(deliveryStage({...parcel,shipmentStatus:'RTO DELIVERED'}),'RTO');
  assert.equal(deliveryStage({...parcel,shipmentStatus:'REATTEMPT REQUESTED'}),null);
  assert.equal(deliveryStage({...parcel,paymentMethod:'Online',shipmentStatus:'RTO'}),null);
  const refunded={...order,status:'REFUNDED',paymentStatus:'REFUNDED'};
  assert.ok(receiptError(refunded,null));
});
