'use strict';

const { sequelize, Order, OrderItem, Product, ProductVariant, InventoryMovementLog } = require('../models');
const { Op } = require('sequelize');

const EXPIRY_WINDOW_MS = 15 * 60 * 1000;
const THROTTLE_MS = 60 * 1000;

let lastRunAt = 0;
let inFlightPromise = null;

/**
 * Expires unpaid online orders older than 15 minutes and restores their stock
 * if inventory was already deducted. Runs on-demand (throttled) instead of via cron.
 */
const runExpiryPass = async () => {
  try {
    const fifteenMinutesAgo = new Date(Date.now() - EXPIRY_WINDOW_MS);

    const ordersToExpire = await Order.findAll({
      where: {
        status: 'PENDING_PAYMENT',
        createdAt: {
          [Op.lt]: fifteenMinutesAgo
        }
      },
      include: [{ model: OrderItem, as: 'items' }]
    });

    for (const order of ordersToExpire) {
      const transaction = await sequelize.transaction();
      try {
        const [affectedRows] = await Order.update(
          { status: 'EXPIRED', inventoryProcessed: false },
          {
            where: {
              id: order.id,
              status: 'PENDING_PAYMENT'
            },
            transaction
          }
        );

        if (affectedRows > 0) {
          if (order.inventoryProcessed) {
            for (const item of order.items || []) {
              if (item.variantId) {
                const variant = await ProductVariant.findOne({
                  where: { id: item.variantId },
                  lock: transaction.LOCK.UPDATE,
                  transaction
                });
                if (variant) {
                  await variant.increment('stock', { by: item.quantity, transaction });
                }
              }

              const product = await Product.findOne({
                where: { id: item.productId },
                lock: transaction.LOCK.UPDATE,
                transaction
              });
              if (product) {
                await product.increment('stock', { by: item.quantity, transaction });
              }

              await InventoryMovementLog.create({
                productId: item.productId,
                variantId: item.variantId || null,
                orderId: order.id,
                quantity: item.quantity,
                type: 'ORDER_CANCEL_RESTOCK',
                reason: `Order payment timeout (15 min expired): ${order.orderNumber}`
              }, { transaction });
            }
          }

          await transaction.commit();
          console.log(`[OrderExpiry] Expired unpaid Order ${order.orderNumber} (ID: ${order.id}) and restocked inventory.`);
        } else {
          await transaction.rollback();
        }
      } catch (err) {
        await transaction.rollback();
        console.error(`[OrderExpiry] Error expiring order ${order.id}:`, err.message);
      }
    }
  } catch (err) {
    console.error('[OrderExpiry] Error running order expiry pass:', err.message);
  }
};

const expireUnpaidOrders = async ({ force = false } = {}) => {
  if (inFlightPromise) {
    await inFlightPromise;
    if (!force) return;
  }

  const now = Date.now();
  if (!force && now - lastRunAt < THROTTLE_MS) {
    return;
  }

  lastRunAt = now;
  inFlightPromise = runExpiryPass().finally(() => {
    inFlightPromise = null;
  });

  return inFlightPromise;
};

module.exports = { expireUnpaidOrders, EXPIRY_WINDOW_MS };
