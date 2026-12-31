import test from 'node:test';
import assert from 'node:assert/strict';
import {salesRows,detailedSales} from './salesDetails.js';

const row = { id:'ORD1', date:'2026-01-01', net:370, discount:30, currency:'INR', isRevenue:true, items:[
  {productId:1, productName:'Cap',totalPrice:100,quantity:2,product:{category:{name:'Caps'},subcategory:{name:'Surgical'}}},
  {productId:2, productName:'Gown',totalPrice:200,quantity:1,product:{category:{name:'Gowns'}}},
]};
test('category filters merchandise and prorates discounts',()=>{
  const lines = salesRows(row,'Caps');
  assert.equal(lines.length,1);
  assert.equal(lines[0].Revenue,90);
  assert.equal(lines[0]['Net Sales'],90);
  assert.equal(lines[0]['Order ID'],'ORD1');
  assert.equal(lines[0].Subcategory,'Surgical');
  assert.equal(lines[0].Units,2);
});
test('paid units, unsold products, excluded refunds and year boundary',()=>{
  const paid = {...row,lines:salesRows(row,'All Categories')};
  const report = detailedSales([paid,{...paid,isRevenue:false}], [{id:'3:9',name:'Apron'},{id:'3:10',name:'Apron'}], 'All Categories','Week');
  assert.deepEqual(report['Product sales'].map(p=>p.Units),[2,1,0]);
  assert.deepEqual(report['Sales Overview'],[{Week:'2025-12-29',Currency:'INR',Orders:1,Revenue:370}]);
});

test('order details show variant options and omit internal IDs from report sheets',()=>{
  const items=[{...row.items[0],selectedVariant:{Size:'M',Color:'Blue'},variant:{sku:'CAP-M'}}];
  const lines=salesRows({...row,items},'All Categories');
  const report=detailedSales([{...row,lines}],[],'All Categories','Day');
  const item=report['Order items'][0];
  assert.deepEqual([item.SKU,item.Size,item.Colour],['CAP-M','M','Blue']);
  for(const rows of Object.values(report)) assert.ok(!('ProductID' in rows[0]));
});
