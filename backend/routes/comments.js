const express = require('express');
const { body, validationResult } = require('express-validator');
const { Comment, Task, User, ProjectMember, Project } = require('../models');
const { protect } = require('../middleware/auth');
const { notifyUser } = require('../utils/notify');

const router = express.Router();

router.use(protect);

async function assertTaskAccess(taskId, userId) {
  const task = await Task.findByPk(taskId);
  if (!task) return { task: null };

  const project = await Project.findByPk(task.projectId);
  const isOwner = project?.ownerId === userId;
  const membership = await ProjectMember.findOne({ where: { projectId: task.projectId, userId } });

  return { task, allowed: isOwner || !!membership };
}

// GET /api/tasks/:taskId/comments
router.get('/tasks/:taskId/comments', async (req, res) => {
  try {
    const { task, allowed } = await assertTaskAccess(req.params.taskId, req.user.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });
    if (!allowed) return res.status(403).json({ message: 'You do not have access to this task' });

    const comments = await Comment.findAll({
      where: { taskId: req.params.taskId },
      include: [{ model: User, as: 'author', attributes: ['id', 'name', 'email', 'avatarColor'] }],
      order: [['createdAt', 'ASC']],
    });

    res.json({ comments });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error fetching comments' });
  }
});

// POST /api/tasks/:taskId/comments
router.post(
  '/tasks/:taskId/comments',
  [body('text').trim().notEmpty().withMessage('Comment cannot be empty')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    try {
      const { task, allowed } = await assertTaskAccess(req.params.taskId, req.user.id);
      if (!task) return res.status(404).json({ message: 'Task not found' });
      if (!allowed) return res.status(403).json({ message: 'You do not have access to this task' });

      const comment = await Comment.create({
        taskId: req.params.taskId,
        userId: req.user.id,
        text: req.body.text,
      });

      const full = await Comment.findByPk(comment.id, {
        include: [{ model: User, as: 'author', attributes: ['id', 'name', 'email', 'avatarColor'] }],
      });

      const io = req.app.get('io');
      io?.to(`project:${task.projectId}`).emit('comment:new', { taskId: task.id, comment: full });

      // Notify the task's assignee (and creator) that a comment was added, unless they wrote it
      const notifyTargets = new Set([task.assigneeId, task.createdById].filter(Boolean));
      notifyTargets.delete(req.user.id);
      for (const targetId of notifyTargets) {
        await notifyUser(io, {
          userId: targetId,
          type: 'new_comment',
          message: `${req.user.name} commented on "${task.title}"`,
          projectId: task.projectId,
          taskId: task.id,
        });
      }

      res.status(201).json({ comment: full });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: 'Server error posting comment' });
    }
  }
);

// DELETE /api/comments/:id - author can delete their own comment
router.delete('/comments/:id', async (req, res) => {
  try {
    const comment = await Comment.findByPk(req.params.id);
    if (!comment) return res.status(404).json({ message: 'Comment not found' });
    if (comment.userId !== req.user.id) {
      return res.status(403).json({ message: 'You can only delete your own comments' });
    }

    const task = await Task.findByPk(comment.taskId);
    await comment.destroy();

    const io = req.app.get('io');
    if (task) {
      io?.to(`project:${task.projectId}`).emit('comment:deleted', { taskId: task.id, commentId: req.params.id });
    }

    res.json({ message: 'Comment deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error deleting comment' });
  }
});

module.exports = router;
