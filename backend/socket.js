const { Server } = require('socket.io');
const { verifyToken } = require('./utils/jwt');
const { User } = require('./models');

function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || '*',
      methods: ['GET', 'POST'],
    },
  });

  // Authenticate every socket connection using the JWT sent from the client
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication error: no token'));

      const decoded = verifyToken(token);
      const user = await User.findByPk(decoded.id);
      if (!user) return next(new Error('Authentication error: user not found'));

      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Authentication error: invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user.id;

    // Every user has a private room used for direct notifications
    socket.join(`user:${userId}`);

    // Client asks to join a project room so it receives live board updates
    socket.on('project:join', (projectId) => {
      socket.join(`project:${projectId}`);
    });

    socket.on('project:leave', (projectId) => {
      socket.leave(`project:${projectId}`);
    });

    socket.on('disconnect', () => {
      // No-op: rooms are cleaned up automatically by socket.io
    });
  });

  return io;
}

module.exports = { initSocket };
