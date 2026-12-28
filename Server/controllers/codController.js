const { sequelize, Order } = require('../models');
const CodReceipt = require('../models/CodReceipt');
const { receiptError } = require('../services/cod');

exports.record = settle => async (req, res) => {
  const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim() : '';
  const actor = (req.admin.name || req.admin.email || 'Admin') + ' (#' + req.admin.id + ')';
  try {
    const result = await sequelize.transaction(async transaction => {
      const order = await Order.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!order) return { error: 'Order not found.', status: 404 };
      const receipt = await CodReceipt.findByPk(order.id, { transaction });
      const error = receiptError(order, receipt, settle, reference);
      if (error) return { error, status: 409 };
      if (Number(req.body?.amount) !== Number(order.totalAmount)) {
        return { error: 'Order amount changed. Refresh and check the amount.', status: 409 };
      }
      const fields = settle
        ? { settledAt: new Date(), settledBy: actor, reference }
        : { collectedAt: new Date(), collectedBy: actor };
      if (receipt) await receipt.update(fields, { transaction });
      else await CodReceipt.create({ orderId: order.id, amount: order.totalAmount, ...fields }, { transaction });
      if (!settle) await order.update({ paymentStatus: 'PAID' }, { transaction });
      return { success: true, paymentStatus: order.paymentStatus };
    });
    if (result.error) return res.status(result.status).json({ success: false, message: result.error });
    res.json(result);
  } catch (error) {
    console.error('COD recording failed', error.message);
    res.status(500).json({ success: false, message: 'Could not record COD payment.' });
  }
};
