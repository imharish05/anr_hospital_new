const { sequelize, InventoryMovementLog } = require('../models');

module.exports = async function manualStock(record, updates, req) {
  if (updates.stock == null) return record.update(updates);
  return sequelize.transaction(async transaction => {
    const current = await record.constructor.findByPk(record.id, { transaction, lock: transaction.LOCK.UPDATE });
    const before = Number(current.stock);
    const after = Number(updates.stock);
    if (!Number.isSafeInteger(after) || after < 0) throw new Error('Invalid stock');
    await current.update(updates, { transaction });
    record.set(current.get({ plain: true }), { raw: true });
    if (after !== before) {
      await InventoryMovementLog.create({
        productId: current.productId ?? current.id, variantId: current.productId ? current.id : null,
        type: 'MANUAL_ADJUSTMENT', adminUserId: req.admin.id, quantity: after - before,
        reason: 'Admin inventory edit ' + before + ' to ' + after,
      }, { transaction });
    }
  });
};
