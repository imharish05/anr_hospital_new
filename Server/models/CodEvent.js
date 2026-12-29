const { DataTypes } = require('sequelize');
const db = require('../config/db');

// Append-only operational details, separate from the customer-visible order timeline.
module.exports = db.define('CodEvent', {
  orderId: { type: DataTypes.INTEGER, allowNull: false },
  action: { type: DataTypes.STRING(32), allowNull: false },
  actor: { type: DataTypes.STRING, allowNull: false },
  details: { type: DataTypes.JSON, allowNull: false }
}, { indexes: [{ fields: ['orderId', 'id'] }] });
