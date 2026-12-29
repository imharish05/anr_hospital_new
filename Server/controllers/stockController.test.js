const test = require('node:test');
const assert = require('node:assert/strict');
const {sequelize, Product, ProductVariant, InventoryMovementLog} = require('../models');
const {adjustStock} = require('./stockController');

function setup(t) {
  const update = async function(values) {Object.assign(this,values);};
  const product = {id:1,stock:15,update};
  const variants = [{id:2,stock:10,update},{id:3,stock:5,update}];
  const logs = [];
  const tx = {LOCK:{UPDATE:true}};
  t.mock.method(sequelize,'transaction',async cb=>cb(tx));
  t.mock.method(Product,'findByPk',async ()=>product);
  t.mock.method(ProductVariant,'findAll',async ()=>variants);
  t.mock.method(InventoryMovementLog,'create',async (entry,options)=>{
    assert.equal(options.transaction,tx);
    logs.push(entry);
  });
  async function save(stock,previous,variantId='2'){
    const res={status(code){this.code=code;return this;},json(data){this.data=data;}};
    await adjustStock({params:{id:'1',variantId},body:{stock,previous},admin:{id:7}},res);
    return res.code;
  }
  return {product,variants,logs,save};
}

test('stock saves adjust the group total and log the signed difference once',async t=>{
  const {product,variants,logs,save}=setup(t);
  assert.equal(await save(0,10),200);
  assert.equal(variants[0].stock,0);
  assert.equal(product.stock,5);
  assert.equal(logs[0].quantity,-10);
  assert.equal(logs[0].adminUserId,7);
  assert.equal(await save(8,10),409);
  assert.equal(await save(0,0),200);
  assert.equal(logs.length,1);
});
test('reject invalid, unrelated or aggregated edits and allow simple products',async t=>{
  const {product,variants,logs,save}=setup(t);
  for(const n of [-1,2.5,'',null,2147483648])assert.equal(await save(n,10),400);
  assert.equal(await save(20,15,null),409);
  assert.equal(await save(20,15,'9'),409);
  assert.equal(logs.length,0);
  variants.length=0;
  assert.equal(await save(18,15,null),200);
  assert.equal(product.stock,18);
  assert.equal(logs[0].variantId,null);
});
