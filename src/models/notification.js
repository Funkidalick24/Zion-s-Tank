const { DataTypes } = require('sequelize');
const { sequelize } = require('../database/connection');
const User = require('./user');

const Notification = sequelize.define('Notification', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  userId: { type: DataTypes.INTEGER, allowNull: false, references: { model: User, key: 'id' }, field: 'user_id' },
  type: { type: DataTypes.ENUM('message', 'verification', 'product', 'event', 'system'), allowNull: false },
  title: { type: DataTypes.STRING(160), allowNull: false },
  body: { type: DataTypes.STRING(500), allowNull: false },
  resourceType: { type: DataTypes.STRING(40), allowNull: true, field: 'resource_type' },
  resourceId: { type: DataTypes.INTEGER, allowNull: true, field: 'resource_id' },
  isRead: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_read' },
  readAt: { type: DataTypes.DATE, allowNull: true, field: 'read_at' },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' }
}, { tableName: 'notifications', timestamps: false, indexes: [{ fields: ['user_id', 'is_read', 'created_at'] }] });

Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });
module.exports = Notification;