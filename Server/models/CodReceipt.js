const { DataTypes } = require('sequelize');
const db = require('../config/db');

// Separate from the public order payload. Previously paid orders may have no recorded collector.
module.exports = db.define('CodReceipt', {
  orderId: { type: DataTypes.INTEGER, primaryKey: true },
  collectedAt: DataTypes.DATE,
  collectedBy: DataTypes.STRING,
  settledAt: DataTypes.DATE,
  settledBy: DataTypes.STRING,
  reference: DataTypes.STRING(100),
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false }
});
