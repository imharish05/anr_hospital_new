const { sequelize, Order, OrderItem } = require('../models');
const CodReceipt = require('../models/CodReceipt');
const CodEvent = require('../models/CodEvent');
const { receiptError, isCod, deliveryStage, paymentDetails, requireValue, text } = require('../services/cod');
const { restockOrderItems, releaseCouponUsage } = require('./orderController');

exports.record = action => async (req, res) => {
  const body = req.body || {};
  const actor = (req.admin.name || req.admin.email || 'Admin') + ' (#' + req.admin.id + ')';
  try {
    const result = await sequelize.transaction(async transaction => {
      const order = await Order.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      requireValue(order && isCod(order.paymentMethod), 'COD order not found.');
      const log = (type, details) => CodEvent.create({ orderId:order.id, action:type, actor, details }, { transaction });
      if (action === 'delivery') {
        const stage = deliveryStage(order);
        const refundReturn = order.status === 'REFUNDED' && order.paymentStatus === 'REFUNDED';
        const inTransit = ['SHIPPED','OUT_FOR_DELIVERY'].includes(order.status) && order.paymentStatus === 'UNPAID';
        const allowed = refundReturn && order.inventoryProcessed ? ['verify'] :
          !inTransit ? [] : stage === 'RTO' ? ['verify'] :
          stage === 'Delivery failed' ? ['retry','return'] : ['fail','return'];
        requireValue(allowed.includes(body.step), 'Delivery stage changed. Refresh the order.');
        const reason = text(body.notes,'the reason or verification notes',500);
        const changes = { shipmentStatus: { fail:'DELIVERY FAILED',retry:'REATTEMPT REQUESTED',return:'RTO IN TRANSIT',verify:'RETURN_VERIFIED' }[body.step] };
        if (body.step === 'verify') {
          requireValue(body.verified === true && order.inventoryProcessed, 'Verify the returned items before restocking.');
          const items = await OrderItem.findAll({ where:{ orderId:order.id }, transaction, lock:transaction.LOCK.UPDATE });
          requireValue(items.length, 'No order items to restore.');
          await restockOrderItems({ id:order.id, items }, 'Verified COD return: ' + reason, transaction, true);
          changes.inventoryProcessed = false;
          if (!refundReturn) {
            await releaseCouponUsage(order, transaction);
            changes.status = 'CANCELLED';
            const timeline = typeof order.statusTimeline === 'string' ? JSON.parse(order.statusTimeline) : order.statusTimeline;
            changes.statusTimeline = { ...timeline, CANCELLED:new Date().toISOString() };
          }
        }
        await order.update(changes,{ transaction });
        await log(body.step, { reason });
        return { success:true };
      }

      requireValue(['collect','history'].includes(action), 'Unknown COD action.');
      const receipt = await CodReceipt.findByPk(order.id, { transaction });
      const historical = action === 'history';
      if (historical) {
        requireValue(order.status === 'DELIVERED' && order.paymentStatus === 'PAID' && !receipt?.collectedAt,
          'Only paid orders without a collection record qualify.');
      } else {
        const error = receiptError(order, receipt);
        requireValue(!error, error);
      }
      const details = paymentDetails(order, action === 'collect' ? {
        ...body, collected:body.collected ?? order.totalAmount, time:new Date().toISOString()
      } : body, historical);
      if (historical && receipt?.settledAt) requireValue(details.collectedAt <= new Date(receipt.settledAt),
        'Collection must precede settlement.');
      const fields = { collectedAt: details.collectedAt, collectedBy: actor };
      if (receipt) await receipt.update(fields, { transaction });
      else await CodReceipt.create({ orderId: order.id, amount: order.totalAmount, ...fields }, { transaction });
      if (action === 'collect') await order.update({ paymentStatus: 'PAID' }, { transaction });
      await log(historical ? 'collect' : action, { ...details, historical });
      return { success: true, paymentStatus: order.paymentStatus };
    });
    res.json(result);
  } catch (error) {
    if (error.codValidation) return res.status(409).json({ success:false, message:error.message });
    console.error('COD recording failed', error.message);
    res.status(500).json({ success: false, message: 'Could not record COD payment.' });
  }
};
