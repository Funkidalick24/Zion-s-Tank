const { Notification } = require('../models');

async function listNotifications(req, res) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const where = { userId: req.user.id };
    if (req.query.unread === 'true') where.isRead = false;
    const { count, rows } = await Notification.findAndCountAll({
      where, limit, offset: (page - 1) * limit, order: [['createdAt', 'DESC']]
    });
    const unreadCount = await Notification.count({ where: { userId: req.user.id, isRead: false } });
    return res.json({ success: true, notifications: rows, unreadCount, pagination: { page, limit, total: count, pages: Math.ceil(count / limit) } });
  } catch (error) {
    console.error('listNotifications error:', error);
    return res.status(500).json({ success: false, message: 'Unable to load notifications.' });
  }
}

async function markNotificationRead(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ success: false, message: 'Invalid notification ID.' });
    const item = await Notification.findOne({ where: { id, userId: req.user.id } });
    if (!item) return res.status(404).json({ success: false, message: 'Notification not found.' });
    if (!item.isRead) await item.update({ isRead: true, readAt: new Date() });
    return res.json({ success: true, notification: item });
  } catch (error) {
    console.error('markNotificationRead error:', error);
    return res.status(500).json({ success: false, message: 'Unable to update notification.' });
  }
}

async function markAllNotificationsRead(req, res) {
  try {
    const [updated] = await Notification.update({ isRead: true, readAt: new Date() }, { where: { userId: req.user.id, isRead: false } });
    return res.json({ success: true, updated });
  } catch (error) {
    console.error('markAllNotificationsRead error:', error);
    return res.status(500).json({ success: false, message: 'Unable to update notifications.' });
  }
}

module.exports = { listNotifications, markNotificationRead, markAllNotificationsRead };