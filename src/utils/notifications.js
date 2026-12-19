const { Notification } = require('../models');

async function createNotification({ userId, type, title, body, resourceType = null, resourceId = null }) {
  if (!userId || !type || !title || !body) return null;
  return Notification.create({ userId, type, title: String(title).slice(0, 160), body: String(body).slice(0, 500), resourceType, resourceId });
}

module.exports = { createNotification };