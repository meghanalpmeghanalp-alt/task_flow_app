const express = require('express');
const { body, validationResult } = require('express-validator');
const { Task, User, Comment, ProjectMember } = require('../models');
const { protect } = require('../middleware/auth');
const { requireProjectMember } = require('../middleware/projectAccess');
const { notifyUser } = require('../utils/notify');

const router = express.Router();

router.use(protect);

const taskIncludes = [
  { model: User, as: 'assignee', attributes: ['id', 'name', 'email', 'avatarColor'] },
  { model: User, as: 'createdBy', attributes: ['id', 'name', 'email', 'avatarColor'] },
];

// Ensures a given userId is actually a member of the project, so tasks
// can only be assigned to people who belong to it.
async function assertProjectMember(projectId, userId) {
  if (!userId) return true;
  const project = require('../models').Project;
  const proj = await project.findByPk(projectId);
  if (proj && proj.ownerId === userId) return true;
  const membership = await ProjectMember.findOne({ where: { projectId, userId } });
  return !!membership;
}

// GET /api/projects/:projectId/tasks - list all tasks in a project (grouped by status on client)
router.get('/projects/:projectId/tasks', requireProjectMember, async (req, res) => {
  try {
    const tasks = await Task.findAll({
      where: { projectId: req.params.projectId },
      include: taskIncludes,
      order: [['position', 'ASC'], ['createdAt', 'ASC']],
    });
    res.json({ tasks });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error fetching tasks' });
  }
});

// POST /api/projects/:projectId/tasks - create a task
router.post(
  '/projects/:projectId/tasks',
  requireProjectMember,
  [body('title').trim().notEmpty().withMessage('Task title is required')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    try {
      const { title, description, status, priority, assigneeId, dueDate } = req.body;

      if (assigneeId) {
        const ok = await assertProjectMember(req.params.projectId, assigneeId);
        if (!ok) return res.status(400).json({ message: 'Assignee must be a project member' });
      }

      const count = await Task.count({
        where: { projectId: req.params.projectId, status: status || 'todo' },
      });

      const task = await Task.create({
        projectId: req.params.projectId,
        title,
        description: description || '',
        status: status || 'todo',
        priority: priority || 'medium',
        assigneeId: assigneeId || null,
        dueDate: dueDate || null,
        createdById: req.user.id,
        position: count,
      });

      const full = await Task.findByPk(task.id, { include: taskIncludes });

      const io = req.app.get('io');
      io?.to(`project:${req.params.projectId}`).emit('task:created', full);

      if (assigneeId && assigneeId !== req.user.id) {
        await notifyUser(io, {
          userId: assigneeId,
          type: 'task_assigned',
          message: `You were assigned to "${title}"`,
          projectId: req.params.projectId,
          taskId: task.id,
        });
      }

      res.status(201).json({ task: full });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: 'Server error creating task' });
    }
  }
);

// Helper to load a task and check the requester belongs to its project
async function loadTaskWithAccessCheck(req, res) {
  const task = await Task.findByPk(req.params.id);
  if (!task) {
    res.status(404).json({ message: 'Task not found' });
    return null;
  }
  const ok = await assertProjectMember(task.projectId, req.user.id) ||
    (await require('../models').Project.findByPk(task.projectId))?.ownerId === req.user.id;
  if (!ok) {
    res.status(403).json({ message: 'You do not have access to this task' });
    return null;
  }
  return task;
}

// PUT /api/tasks/:id - update a task (title, description, priority, assignee, dueDate, status)
router.put('/tasks/:id', async (req, res) => {
  try {
    const task = await loadTaskWithAccessCheck(req, res);
    if (!task) return;

    const { title, description, priority, assigneeId, dueDate, status, position } = req.body;
    const prevStatus = task.status;
    const prevAssignee = task.assigneeId;

    if (assigneeId !== undefined && assigneeId !== null) {
      const ok = await assertProjectMember(task.projectId, assigneeId);
      if (!ok) return res.status(400).json({ message: 'Assignee must be a project member' });
    }

    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (priority !== undefined) task.priority = priority;
    if (assigneeId !== undefined) task.assigneeId = assigneeId;
    if (dueDate !== undefined) task.dueDate = dueDate;
    if (status !== undefined) task.status = status;
    if (position !== undefined) task.position = position;

    await task.save();
    const full = await Task.findByPk(task.id, { include: taskIncludes });

    const io = req.app.get('io');
    io?.to(`project:${task.projectId}`).emit('task:updated', full);

    if (status !== undefined && status !== prevStatus) {
      io?.to(`project:${task.projectId}`).emit('task:status_changed', full);
      if (task.assigneeId && task.assigneeId !== req.user.id) {
        await notifyUser(io, {
          userId: task.assigneeId,
          type: 'task_status_changed',
          message: `Task "${task.title}" moved to ${status}`,
          projectId: task.projectId,
          taskId: task.id,
        });
      }
    }

    if (assigneeId !== undefined && assigneeId !== prevAssignee && assigneeId && assigneeId !== req.user.id) {
      await notifyUser(io, {
        userId: assigneeId,
        type: 'task_assigned',
        message: `You were assigned to "${task.title}"`,
        projectId: task.projectId,
        taskId: task.id,
      });
    }

    res.json({ task: full });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error updating task' });
  }
});

// DELETE /api/tasks/:id
router.delete('/tasks/:id', async (req, res) => {
  try {
    const task = await loadTaskWithAccessCheck(req, res);
    if (!task) return;

    const projectId = task.projectId;
    await Comment.destroy({ where: { taskId: task.id } });
    await task.destroy();

    const io = req.app.get('io');
    io?.to(`project:${projectId}`).emit('task:deleted', { id: req.params.id, projectId });

    res.json({ message: 'Task deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error deleting task' });
  }
});

// GET /api/tasks/:id - single task detail
router.get('/tasks/:id', async (req, res) => {
  try {
    const task = await loadTaskWithAccessCheck(req, res);
    if (!task) return;
    const full = await Task.findByPk(task.id, { include: taskIncludes });
    res.json({ task: full });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error fetching task' });
  }
});

module.exports = router;
