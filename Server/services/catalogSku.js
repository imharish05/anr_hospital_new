const db = require('../config/db');
const { QueryTypes } = require('sequelize');

const productCode = n => 'ANR' + String(n).padStart(4, '0');

// The counter row is locked until the increment commits, including across workers.
async function allocate(productId, transaction) {
  if (!transaction) return db.transaction(t => allocate(productId, t));
  const scope = productId == null ? 'products' : 'variants:' + productId;
  const opts = { transaction, replacements: { scope } };
  await db.query('INSERT INTO CatalogCounters (scope, n) VALUES (:scope, 1) ON DUPLICATE KEY UPDATE n=n+1', opts);
  const [{ n }] = await db.query('SELECT n FROM CatalogCounters WHERE scope=:scope', { ...opts, type: QueryTypes.SELECT });
  if (productId == null) return productCode(n);
  const product = await db.models.Product.findByPk(productId, { attributes: ['sku'], transaction });
  if (!product?.sku) throw new Error('Product SKU missing');
  return product.sku + '-V' + n;
}

async function migrateCatalog() {
  await db.query('CREATE TABLE IF NOT EXISTS CatalogCounters (scope VARCHAR(64) PRIMARY KEY, n INT UNSIGNED NOT NULL) ENGINE=InnoDB');
  await db.query('CREATE TABLE IF NOT EXISTS CatalogSkuHistory (kind VARCHAR(16), rowId BIGINT, oldSku VARCHAR(80), newSku VARCHAR(80), PRIMARY KEY(kind,rowId)) ENGINE=InnoDB');
  await db.transaction(async transaction => {
    const query = (sql, replacements = {}) => db.query(sql, { transaction, replacements });
    await query("INSERT IGNORE INTO CatalogCounters VALUES ('migration',0)");
    const [[marker]] = await query("SELECT n FROM CatalogCounters WHERE scope='migration' FOR UPDATE");
    if (Number(marker.n)) return;
    const { Product, ProductVariant } = db.models;
    const read = (model, attrs) => model.findAll({
      attributes: ['id', 'sku', ...attrs], order: [['id', 'ASC']], raw: true,
      transaction, lock: transaction.LOCK.UPDATE, paranoid: false
    });
    const products = await read(Product, []);
    const variants = await read(ProductVariant, ['productId']);
    const counts = new Map();
    const codes = new Map(products.map((p,i) => [p.id, productCode(i+1)]));
    for (const [model, rows] of [[Product, products], [ProductVariant, variants]]) {
      const kind = model.name;
      const update = (id, sku) => model.update({ sku }, {
        where: { id }, transaction, hooks: false, silent: true, validate: false, paranoid: false
      });
      // Free existing unique keys before assigning the new sequence.
      for (const row of rows) await update(row.id, 'ANR-MIGRATING-' + row.id);
      for (const row of rows) {
        let sku = codes.get(row.id);
        if (model === ProductVariant) {
          const n = (counts.get(row.productId) || 0) + 1;
          counts.set(row.productId, n);
          if (!codes.has(row.productId)) throw new Error('Orphan variant ' + row.id);
          sku = codes.get(row.productId) + '-V' + n;
        }
        await query('INSERT INTO CatalogSkuHistory VALUES (:kind,:id,:old,:sku)', { kind, id: row.id, old: row.sku, sku });
        await update(row.id, sku);
      }
    }
    await query("INSERT INTO CatalogCounters VALUES ('products',:n)", { n: products.length });
    for (const [id,n] of counts) await query('INSERT INTO CatalogCounters VALUES (:scope,:n)', { scope: 'variants:' + id, n });
    await query("UPDATE CatalogCounters SET n=1 WHERE scope='migration'");
  });
}

module.exports = { allocate, migrateCatalog };
