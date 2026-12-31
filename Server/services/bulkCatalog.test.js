const test = require('node:test');
const assert = require('node:assert/strict');
const { sequelize, Product } = require('../models');
const { list, snapshot } = require('./bulkCatalog');

test('catalog search scopes products, filters active records and uses cursor pagination', async t => {
  let sql;
  t.mock.method(sequelize, 'query', async query => {
    sql = query;
    return Array.from({length:21}, (_,i)=>({id: i+31, get(key){return this[key];}}));
  });
  let data;
  await list({query:{categoryId:'3',subCategoryId:'7',after:'30',search:'CAP'}},
    {json: result => {data=result;}}, err => {throw err;});
  assert.equal(data.products.length,20);
  assert.equal(data.hasMore,true);
  for (const part of ['categoryId` = 3','subCategoryId` = 7','id` > 30','LIMIT 21','sku` LIKE','name` LIKE']) assert.ok(sql.includes(part),sql);
  assert.equal(sql.match(/isActive/g).length,3);
});

test('submitted catalog items are rechecked and parsed by the admin enquiry reader', async t => {
  const {parseBulkEnquiry} = await import('../../Admin/src/utils/bulkRequests.js');
  const product = {id:1, name:'Surgical Cap', sku:'CAP01',category:{name:'Caps'},subcategory:{name:'OT'},subCategoryId:7};
  t.mock.method(Product,'findOne',async ({where})=>where.id===1 && where.categoryId===3 ? product : null);
  const selection={productId:1,categoryId:3,subCategoryId:7};
  const message=await snapshot(selection);
  const details=parseBulkEnquiry({message});
  assert.equal(details.category,'Caps');
  assert.equal(details.subcategory,'OT');
  assert.match(details.product,/Surgical Cap .*CAP01.*ID 1/);
  assert.equal(await snapshot({...selection,subCategoryId:8}),null);
  assert.equal(await snapshot({...selection,productId:2}),null);
  product.subcategory=null;
  product.subCategoryId=null;
  assert.match(await snapshot({...selection,subCategoryId:null}),/Uncategorized/);
  assert.equal(parseBulkEnquiry({message:'Product: Custom apron'}).product,'Custom apron');
});

test('quote preserves quantities and embroidery for each SKU and rejects invalid combinations', async t => {
  const {ProductVariant} = require('../models');
  const {parseBulkEnquiry} = await import('../../Admin/src/utils/bulkRequests.js');
  t.mock.method(Product,'findOne',async ()=>({id:4,category:{name:'Scrubs'},name:'Classic',isEmbroideryAvailable:true}));
  t.mock.method(ProductVariant,'findAll',async ()=>[
    {id:21,sku:'ANR-S',attributes:{Color:'Black',Size:'S'},customEmbroidery:{enabled:true,top:{enabled:true}}},
    {id:22,sku:'ANR-M',attributes:{Color:'Blue',Size:'M'}}
  ]);
  const selection = {productId:4,categoryId:3,items:[
    {variantId:21,quantity:12,embroidery:{top:true,text:'Dr Alex / White',logo:'/uploads/embroidery/logo.png'}},
    {variantId:22,quantity:13}
  ]};
  const details = parseBulkEnquiry({message:await snapshot(selection)});
  assert.match(details.uniforms[0],/12 pcs.*ANR-S.*Color Black.*Dr Alex.*logo.png/);
  assert.match(details.uniforms[1],/13 pcs.*ANR-M.*Size M.*No embroidery/);
  for (const patch of [{quantity:0},{variantId:22},{variantId:55},{embroidery:{pant:true,text:'Alex'}}]) {
    assert.equal(await snapshot({...selection,items:[{...selection.items[0],...patch}]}),null);
  }
});

test('mixed product quote groups quantities by product and checks each category', async t => {
  const {ProductVariant} = require('../models');
  const {quote} = require('./bulkCatalog');
  const {parseBulkEnquiry} = await import('../../Admin/src/utils/bulkRequests.js');
  t.mock.method(Product,'findAll',async ()=>[
    {id:1,categoryId:3,category:{name:'Scrubs'},name:'Classic'},
    {id:2,categoryId:4,category:{name:'Caps'},name:'Surgical'}
  ]);
  t.mock.method(ProductVariant,'findAll',async ()=>[
    {id:11,productId:1,sku:'S',attributes:{Size:'S'}},
    {id:12,productId:1,sku:'M',attributes:{Size:'M'}}
  ]);
  const groups = [
    {categoryId:3,productId:1,items:[{variantId:11,quantity:40},{variantId:12,quantity:35}]},
    {categoryId:4,productId:2,items:[{variantId:null,quantity:25}]}
  ];
  const result = await quote({groups});
  assert.equal(result.items.reduce((n,r)=>n+r.quantity,0),100);
  const {uniforms} = parseBulkEnquiry(result);
  assert.match(uniforms[0],/Classic.*40 pcs.*Size S/);
  assert.match(uniforms[1],/Classic.*35 pcs.*Size M/);
  assert.match(uniforms[2],/Surgical.*25 pcs/);
  groups[1].categoryId = 3;
  assert.equal(await quote({groups}),null);
});
