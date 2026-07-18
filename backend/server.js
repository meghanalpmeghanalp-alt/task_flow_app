require('dotenv').config({ quiet: true });

// Safety net: if .env wasn't found/loaded (e.g. the copy step was skipped),
// fall back to a dev-only secret instead of crashing every login/register call.
if (!process.env.JWT_SECRET) {
  console.warn(
    '\n⚠️  No JWT_SECRET found in environment — using an insecure development default.\n' +
    '   Create a .env file (see .env.example) before deploying this anywhere real.\n'
  );
  process.env.JWT_SECRET = 'dev-only-insecure-secret-change-me';
}

const express = require('express');
const http = require('http');
const cors = require('cors');

const { sequelize } = require('./models');
const { initSocket } = require('./socket');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const projectRoutes = require('./routes/projects');
const taskRoutes = require('./routes/tasks');
const commentRoutes = require('./routes/comments');
const notificationRoutes = require('./routes/notifications');

const app = express();
const httpServer = http.createServer(app);

// ---- Middleware ----
app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ---- Socket.io ----
const io = initSocket(httpServer);
app.set('io', io); // makes `req.app.get('io')` available inside route handlers

// ---- Routes ----
app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api', taskRoutes); // exposes /api/projects/:projectId/tasks and /api/tasks/:id
app.use('/api', commentRoutes); // exposes /api/tasks/:taskId/comments and /api/comments/:id
app.use('/api/notifications', notificationRoutes);

// ---- 404 handler ----
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// ---- Global error handler ----
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
});

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await sequelize.authenticate();
    console.log('Database connection established.');

    // sync() auto-creates tables based on the models above (fine for dev/demo;
    // use migrations for production).
    await sequelize.sync();
    console.log('Database synced.');

    httpServer.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Unable to start server:', err);
    process.exit(1);
  }
}

start();

module.exports = { app, httpServer };
