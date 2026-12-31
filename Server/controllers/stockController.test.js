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
  async function save(stock,previous,variantId='2',extra={}){
    const res={status(code){this.code=code;return this;},json(data){this.data=data;}};
    await adjustStock({params:{id:'1',variantId},body:{stock,previous,...extra},admin:{id:7}},res);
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

test('limit edits reject conflicts and never log a stock movement', async t => {
  const {product,variants,logs,save}=setup(t);
  assert.equal(await save(10,10,'2',{threshold:12,previousThreshold:10}),200);
  assert.equal(variants[0].lowStockThreshold,12);
  assert.equal(await save(8,10,'2',{threshold:5,previousThreshold:10}),409);
  assert.equal(variants[0].stock,10);
  assert.equal(await save(10,10,'2',{threshold:-1,previousThreshold:12}),400);
  variants.length=0;
  assert.equal(await save(15,15,null,{threshold:4,previousThreshold:10}),200);
  assert.equal(product.lowStockThreshold,4);
  assert.equal(logs.length,0);
});

test('reorder and danger alerts use independent limits and exclude grouped parent stock', async t => {
  const { SiteSetting } = require('../models');
  const { getLowStockAlerts } = require('./stockController');
  let level = 20;
  t.mock.method(SiteSetting, 'findByPk', async key => {
    assert.equal(key, 'inventory');
    return {value: JSON.stringify({globalLowStockThreshold: level})};
  });
  const sql = [];
  t.mock.method(sequelize, 'query', async (query, options) => {
    sql.push(query);
    const rows = options.model === ProductVariant ? [
      {id: 3, productId: 1, stock: 5, lowStockThreshold: null, product:{name:'Cap',lowStockThreshold:5}},
      {id: 4, productId: 1, stock: 0, lowStockThreshold: 0, product:{name:'Cap'}}
    ] : [
      {id:1, stock:5, variants:[{id:3}]},
      {id:2, name:'Gown', stock:20, lowStockThreshold:20},
      ...(level > 12 ? [{id:5,name:'Apron',stock:12,lowStockThreshold:4}] : [])
    ];
    return rows.map(row => ({ ...row, get(key) { return row[key]; } }));
  });
  async function load(query) {
    let data;
    await getLowStockAlerts({query},{json(result){data=result;},status(){return this;}});
    assert.ok(data.success,data.message);
    return data;
  }
  const result = await load({limit:'1',all:'true'});
  assert.ok(sql.every(q=>q.includes('stock` < 20') && q.includes('<= COALESCE') && q.includes('isActive')),sql.join('\n'));
  assert.deepEqual(result.alerts.map(a=>[a.id,a.reorder,a.danger]),[
    ['variant-4',true,true],['variant-3',true,true],['product-2',false,true],['product-5',true,false]
  ]);
  assert.deepEqual([result.total,result.dangerCount,result.reorderCount,result.outOfStock],[4,3,3,1]);
  level = 0;
  const limited = await load({limit:'1'});
  assert.equal(limited.reorderCount,0);
  assert.equal(limited.alerts.length,1);
  assert.equal(limited.alerts[0].threshold,0);
});
