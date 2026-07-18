const { Notification } = require('../models');

/**
 * Creates a notification row and pushes it in real time to the target user's
 * private socket room (see socket.js - each user joins room `user:<id>`).
 */
async function notifyUser(io, { userId, type, message, projectId = null, taskId = null }) {
  if (!userId) return null;

  const notification = await Notification.create({
    userId,
    type,
    message,
    projectId,
    taskId,
  });

  if (io) {
    io.to(`user:${userId}`).emit('notification:new', notification);
  }

  return notification;
}

module.exports = { notifyUser };
