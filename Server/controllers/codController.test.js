const test = require('node:test');
const assert = require('node:assert/strict');
const { sequelize, Order, OrderItem, Product, InventoryMovementLog } = require('../models');
const CodEvent = require('../models/CodEvent');
const CodReceipt = require('../models/CodReceipt');
const { record } = require('./codController');
const { updateStatus } = require('./orderController');

function setup(t, status) {
  const order = {
    id:1, status, paymentMethod:'COD', paymentStatus:'UNPAID', inventoryProcessed:true, totalAmount:500,
    createdAt:'2025-01-01', async update(changes) { Object.assign(this, changes); }
  };
  const events = [];
  let receipt;
  let stock = 0;
  const transaction = { LOCK:{UPDATE:true}, commit:async()=>{}, rollback:async()=>{} };
  t.mock.method(sequelize,'transaction',async cb=>cb ? cb(transaction) : transaction);
  t.mock.method(sequelize,'query',async()=>[]);
  t.mock.method(Order,'findByPk',async (id, options)=>options.transaction ? order : null);
  t.mock.method(Order,'findOne',async()=>order);
  t.mock.method(OrderItem,'findAll',async()=>[{productId:7,quantity:2}]);
  t.mock.method(Product,'findOne',async()=>({increment:async(key,{by})=>{stock+=by;}}));
  t.mock.method(InventoryMovementLog,'create',async()=>{});
  t.mock.method(CodReceipt,'findByPk',async()=>receipt);
  t.mock.method(CodReceipt,'create',async values=>{receipt={...values,async update(changes){Object.assign(this,changes);}};});
  t.mock.method(CodEvent,'create',async values=>events.push(values));
  async function send(action,body) {
    const req = {params:{id:1},admin:{name:'Test',id:1},body};
    const res = { code:200,status(code){this.code=code;return this;},json(data){this.data=data;} };
    await (action==='status' ? updateStatus : record(action))(req,res);
    return res;
  }
  return {send, events, order, stock:()=>stock};
}

const collection = {amount:500,collected:500,method:'Cash',partner:'Courier',agent:'Agent',time:'2025-02-01T12:00:00Z'};

test('collection, duplicate protection and verified refund return', async t=>{
  const {send,order,events,stock} = setup(t,'DELIVERED');
  assert.equal((await send('collect',collection)).code,200);
  assert.equal(order.paymentStatus,'PAID');
  assert.equal((await send('collect',collection)).code,409);
  assert.equal((await send('settle',{})).code,409);
  assert.equal((await send('status',{status:'REFUNDED'})).code,409);
  assert.equal((await send('status',{status:'REFUNDED',amount:500,manualRefund:true,refundReference:'receipt'})).code,200);
  assert.equal(order.paymentStatus,'REFUNDED');
  assert.equal(stock(),0);
  const verify={step:'verify',notes:'Inspected',verified:true};
  assert.equal((await send('delivery',verify)).code,200);
  assert.equal((await send('delivery',verify)).code,409);
  assert.equal(stock(),2);
  assert.deepEqual(events.map(e=>e.action),['collect','refund','verify']);
});

test('failed delivery and reattempt keep stock reserved until verified return',async t=>{
  const {send,order,stock}=setup(t,'SHIPPED');
  assert.equal((await send('status',{status:'CANCELLED'})).code,409);
  for(const step of ['fail','retry','fail','return']){
    assert.equal((await send('delivery',{step,notes:'Courier confirmed'})).code,200);
  }
  assert.equal((await send('status',{status:'DELIVERED'})).code,409);
  assert.equal((await send('delivery',{step:'verify',notes:'Not received'})).code,409);
  assert.equal(stock(),0);
  assert.equal((await send('delivery',{step:'verify',verified:true,notes:'Checked'})).code,200);
  assert.equal(order.status,'CANCELLED');
  assert.equal(stock(),2);
  assert.equal((await send('delivery',{step:'verify',verified:true,notes:'Checked'})).code,409);
  assert.equal(stock(),2);
});

test('quick collection records server time and admin without retyping amount or agent', async t=>{
  const {send,events}=setup(t,'DELIVERED');
  const start = Date.now();
  assert.equal((await send('collect',{amount:499,method:'Cash'})).code,409);
  const result=await send('collect',{amount:500,method:'UPI',time:'2025-01-03'});
  assert.equal(result.data.paymentStatus,'PAID');
  assert.equal(events[0].actor,'Test (#1)');
  assert.equal(events[0].details.method,'UPI');
  assert.ok(events[0].details.collectedAt.getTime() >= start);
});

test('historical collection requires an already paid delivery and is recorded only once', async t=>{
  const {send,order,events}=setup(t,'DELIVERED');
  assert.equal((await send('history',collection)).code,409);
  order.paymentStatus='PAID';
  assert.equal((await send('history',collection)).code,200);
  assert.equal((await send('history',collection)).code,409);
  assert.equal(events[0].details.historical,true);
  assert.equal(order.paymentStatus,'PAID');
});

for (const decision of ['APPROVED', 'REJECTED']) {
  test('COD cancellation held until ' + decision + ' and decided once', async t=>{
    const {order,stock,send} = setup(t,'PROCESSING');
    const {cancelMyOrder} = require('./orderController');
    t.mock.method(require('../models').Customer,'findByPk',async()=>null);
    Object.assign(order,{customerId:8, createdAt:new Date(), items:[{productId:7,quantity:2}],toJSON(){return {...this};}});
    const request = async (actor,body)=>{
      const res = {code:200,status(code){this.code=code;return this;},json(data){this.data=data;}};
      await cancelMyOrder({params:{id:1},...actor,body},res);
      return res;
    };
    const admin = {admin:{id:1}};
    assert.equal((await request({customer:{id:8}},{reason:'Wrong size'})).code,200);
    assert.equal(order.statusTimeline.cancellation.state,'PENDING');
    assert.equal(stock(),0);
    assert.equal((await send('status',{status:'SHIPPED'})).code,409);
    assert.equal((await request(admin,{decision:'REJECTED'})).code,409);
    const result = await request(admin,{decision,remarks:'Reviewed'});
    assert.equal(result.code,200,result.data?.message);
    assert.equal(order.statusTimeline.cancellation.state,decision);
    assert.equal(order.status,decision === 'APPROVED' ? 'CANCELLED' : 'PROCESSING');
    assert.equal(order.paymentStatus,'UNPAID');
    assert.equal((await request(admin,{decision:'APPROVED'})).code,409);
    assert.equal(stock(),decision === 'APPROVED' ? 2 : 0);
  });
}

test('quantity coupon checks whole units before applying discount',async t=>{
  const { Coupon } = require('../models');
  const { validate } = require('./couponController');
  t.mock.method(Coupon,'findOne',async()=>({type:'PERCENT',value:10,isActive:true,minQuantity:3,validFrom:new Date(0),validUntil:new Date(Date.now()+60000)}));
  for (const quantity of [1,2,2.5,3,4]) {
    const res = {status(){return this;},json(data){this.data=data;}};
    await validate({body:{quantity,subtotal:1000,code:'TEST'}},res);
    assert.equal(res.data.valid,quantity>=3);
    if (res.data.valid) assert.equal(res.data.discountAmount,100);
  }
});
