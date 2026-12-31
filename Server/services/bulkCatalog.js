'use strict';
const { Op } = require('sequelize');
const { Product, Category, SubCategory, ProductVariant } = require('../models');

const id = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;
const pageSize = 20;

function catalogQuery(categoryId, subCategoryId) {
  const include = [
    { model: Category, as: 'category', required: true, where: { isActive: true }, attributes: ['name'] },
    { model: SubCategory, as: 'subcategory', required: false, where: { isActive: true, categoryId }, attributes: ['id','name'] }
  ];
  const where = { isActive: true, categoryId,
    [Op.or]: [{ subCategoryId: null }, { '$subcategory.id$': { [Op.ne]: null } }]
  };
  if (subCategoryId) where.subCategoryId = subCategoryId;
  return { where, include, attributes: ['id','name','sku','subCategoryId'] };
}

exports.list = async (req, res, next) => {
  try {
    const {categoryId, subCategoryId, after, search = ''} = req.query;
    if (!id(categoryId) || (subCategoryId && !id(subCategoryId)) || (after && !id(after)) ||
        typeof search !== 'string' || search.length > 100) {
      return res.status(400).json({message:'Invalid catalog filters.'});
    }
    const query = catalogQuery(Number(categoryId), Number(subCategoryId));
    query.attributes.push('slug','images','defaultProductImage');
    if (after) query.where.id = { [Op.gt]: Number(after) };
    if (search.trim()) {
      const pattern = '%' + search.trim().replace(/[\\%_]/g, '\\$&') + '%';
      query.where[Op.and] = [{ [Op.or]: ['name','sku'].map(key => ({ [key]: { [Op.like]: pattern } })) }];
    }
    const rows = await Product.findAll({...query, order:[['id','ASC']], limit:pageSize + 1, subQuery:false});
    const products = rows.slice(0,pageSize).map(p => ({
      id:p.id, name:p.name, sku:p.sku, slug:p.slug, subCategoryId:p.subCategoryId,
      subcategory:p.subcategory, image:p.defaultProductImage || p.images?.[0]
    }));
    const missing = products.filter(p => !p.image && p.name);
    if (missing.length) {
      const photos = await ProductVariant.findAll({
        where:{productId:missing.map(p=>p.id)}, attributes:['productId','image','images'], order:[['id','ASC']]
      });
      for (const p of missing) {
        const photo = photos.find(v => v.productId === p.id && (v.image || v.images?.[0]));
        p.image = photo?.image || photo?.images?.[0] || '';
      }
    }
    res.json({success:true, products, hasMore:rows.length > pageSize});
  } catch (error) { next(error); }
};

async function snapshot(selection, batch) {
  const { categoryId, subCategoryId, productId } = selection;
  if (!id(categoryId) || !id(productId) || (subCategoryId != null && !id(subCategoryId))) return null;
  const query = catalogQuery(Number(categoryId), Number(subCategoryId));
  query.where.id = Number(productId);
  query.attributes.push('isEmbroideryAvailable');
  const product = batch ? batch.products.find(p => p.id === productId && p.categoryId === categoryId &&
    (!p.subCategoryId || p.subcategory?.categoryId === categoryId)) : await Product.findOne(query);
  if (!product || (product.subCategoryId ?? null) !== (subCategoryId == null ? null : Number(subCategoryId))) return null;
  const line = text => String(text).replace(/[\r\n]+/g, ' ');
  const details = [];
  if (selection.items !== undefined) {
    const items = selection.items;
    if (!Array.isArray(items) || !items.length || items.length > 30) return null;
    const variants = batch ? batch.variants.filter(v => v.productId === productId) : await ProductVariant.findAll({
      where:{productId:product.id}, attributes:['id','sku','attributes','colorHex','customEmbroidery']
    });
    for (const [index, item] of items.entries()) {
      if (!item || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 999999) return null;
      const variant = variants.find(v => v.id === item.variantId);
      if (!variant && (variants.length || item.variantId != null)) return null;
      const attrs = Object.entries(variant?.attributes || {}).filter(([,v])=>['number','string'].includes(typeof v))
        .map(([k,v])=>line(k)+' '+line(v)).join(', ');
      const parts = [item.quantity+' pcs', variant?.sku, attrs || variant?.colorHex].filter(Boolean);
      if (item.embroidery) {
        const e = item.embroidery;
        const cfg = variant?.customEmbroidery;
        if (!cfg?.enabled || product.isEmbroideryAvailable === false ||
            (e.top && !cfg.top?.enabled) || (e.pant && !cfg.bottom?.enabled) ||
            (!e.top && !e.pant) || typeof e.text !== 'string' || !e.text.trim() || e.text.length > 700) return null;
        parts.push('Embroidery: '+line(e.text));
        if (e.logo) {
          if (!/^\/uploads\/embroidery\/[a-zA-Z0-9_.-]+\.(png|jpe?g|webp)$/i.test(e.logo)) return null;
          parts.push(e.logo);
        }
      } else parts.push('No embroidery');
      details.push('Uniform '+(index+1)+': '+parts.map(line).join(' | '));
    }
    if (Buffer.byteLength(details.join('\n')) > 45000) return null;
  }
  return [
    'Apparel Category: ' + line(product.category.name),
    'Subcategory: ' + (product.subcategory ? line(product.subcategory.name) : 'Uncategorized'),
    'Product: ' + line(product.name) + (product.sku ? ' (SKU ' + line(product.sku) + ')' : '') + ' [ID ' + product.id + ']',
    ...details
  ].join('\n');
};

exports.snapshot = snapshot;

exports.quote = async selection => {
  if (!selection.groups) {
    const message = await snapshot(selection);
    return message && {message, items:selection.items};
  }
  const groups = selection.groups;
  if (!Array.isArray(groups) || !groups.length || groups.length > 30 ||
      groups.some(g => !g || !Number.isSafeInteger(g.productId) || !Array.isArray(g.items) || !g.items.length || g.items.length > 30)) return null;
  const items = groups.flatMap(g => g.items);
  if (items.length > 30) return null;
  const ids = [...new Set(groups.map(g => g.productId))];
  const [products, variants] = await Promise.all([
    Product.findAll({
      where:{id:ids, isActive:true}, attributes:['id','sku','name','categoryId','subCategoryId','isEmbroideryAvailable'],
      include:[
        {model:Category,as:'category',attributes:['name'],required:true,where:{isActive:true}},
        {model:SubCategory,as:'subcategory',attributes:['name','categoryId'],required:false,where:{isActive:true}}
      ]
    }),
    ProductVariant.findAll({where:{productId:ids},attributes:['id','productId','sku','attributes','colorHex','customEmbroidery']})
  ]);
  const parts = await Promise.all(groups.map(g => snapshot(g,{products,variants})));
  if (parts.some(p=>!p)) return null;
  const blocks = parts.map(p=>p.split('\n'));
  const headers = ['Apparel Category: ', 'Subcategory: ', 'Product: '];
  const lines = headers.map((prefix,i) => prefix + [...new Set(blocks.map(b=>b[i].slice(prefix.length)))].join(' / '));
  let n = 0;
  for (const block of blocks) {
    const name = groups.length > 1 ? block[2].slice(headers[2].length)+' | ' : '';
    for (const row of block.slice(3)) lines.push('Uniform '+(++n)+': '+name+row.replace(/^Uniform \d+: /,''));
  }
  const message = lines.join('\n');
  return Buffer.byteLength(message) <= 50000 ? {message,items} : null;
};
