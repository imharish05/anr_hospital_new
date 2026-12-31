import test from 'node:test';
import assert from 'node:assert/strict';
import {codStage,codActions,codExportRow} from './cod.js';

const paid = {cod:true,orderStatus:'DELIVERED',status:'PAID',amount:100,awb:'0001',receipt:{collectedAt:'2025-01-02',amount:100}};

test('COD ends at payment and keeps refunds and verified returns',()=>{
  const unpaid = {...paid,status:'UNPAID',receipt:null};
  assert.deepEqual(codActions(unpaid),['collect']);
  assert.equal(codStage(unpaid),'Ready to collect');
  assert.equal(codStage(paid),'Paid');
  assert.deepEqual(codActions(paid),['refund']);
  assert.deepEqual(codActions({...paid,receipt:null}),['history','refund']);
  assert.deepEqual(codActions({...unpaid,orderStatus:'SHIPPED',deliveryStage:'RTO'}),['verify']);
  const refunded = {...paid,status:'REFUNDED',orderStatus:'REFUNDED',inventoryProcessed:true};
  assert.equal(codStage(refunded),'Refunded');
  assert.deepEqual(codActions(refunded),['verify']);
});

test('legacy payout data does not affect collection status or Excel columns',()=>{
  const order={...paid,receipt:{...paid.receipt,settledAt:'2025-02-01'},events:{payout:{action:'review'},collect:{method:'UPI',reference:'00123'}}};
  assert.equal(codStage(order),'Paid');
  assert.deepEqual(codActions(order),['refund']);
  const row=codExportRow(order);
  assert.equal(row['Reference ID'],'00123');
  assert.equal(row.Method,'UPI');
  assert.equal(row['Collected amount'],100);
  assert.doesNotMatch(Object.keys(row).join(','),/settl|payout|charges|difference/i);
});
