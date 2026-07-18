const express = require('express');
const { body, validationResult } = require('express-validator');
const { Project, ProjectMember, User, Task } = require('../models');
const { protect } = require('../middleware/auth');
const { requireProjectMember } = require('../middleware/projectAccess');
const { notifyUser } = require('../utils/notify');

const router = express.Router();

router.use(protect);

// GET /api/projects  - all projects the user owns or is a member of
router.get('/', async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      include: [{ model: Project, as: 'projects' }, { model: Project, as: 'ownedProjects' }],
    });

    const map = new Map();
    [...user.ownedProjects, ...user.projects].forEach((p) => map.set(p.id, p));
    const projects = Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    res.json({ projects });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error fetching projects' });
  }
});

// POST /api/projects - create a new project
router.post(
  '/',
  [body('name').trim().notEmpty().withMessage('Project name is required')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    try {
      const { name, description, color } = req.body;

      const project = await Project.create({
        name,
        description: description || '',
        color: color || '#6366f1',
        ownerId: req.user.id,
      });

      await ProjectMember.create({
        projectId: project.id,
        userId: req.user.id,
        role: 'owner',
      });

      res.status(201).json({ project });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: 'Server error creating project' });
    }
  }
);

// GET /api/projects/:id - project details with members
router.get('/:id', requireProjectMember, async (req, res) => {
  try {
    const project = await Project.findByPk(req.params.id, {
      include: [
        { model: User, as: 'members', through: { attributes: ['role'] } },
        { model: User, as: 'owner' },
      ],
    });
    res.json({ project });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error fetching project' });
  }
});

// PUT /api/projects/:id - update project (owner only)
router.put('/:id', requireProjectMember, async (req, res) => {
  if (!req.isProjectOwner) {
    return res.status(403).json({ message: 'Only the project owner can update the project' });
  }
  try {
    const { name, description, color } = req.body;
    if (name !== undefined) req.project.name = name;
    if (description !== undefined) req.project.description = description;
    if (color !== undefined) req.project.color = color;
    await req.project.save();
    res.json({ project: req.project });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error updating project' });
  }
});

// DELETE /api/projects/:id - delete project (owner only)
router.delete('/:id', requireProjectMember, async (req, res) => {
  if (!req.isProjectOwner) {
    return res.status(403).json({ message: 'Only the project owner can delete the project' });
  }
  try {
    await Task.destroy({ where: { projectId: req.project.id } });
    await ProjectMember.destroy({ where: { projectId: req.project.id } });
    await req.project.destroy();
    res.json({ message: 'Project deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error deleting project' });
  }
});

// POST /api/projects/:id/members - invite a user by email (owner only)
router.post('/:id/members', requireProjectMember, async (req, res) => {
  if (!req.isProjectOwner) {
    return res.status(403).json({ message: 'Only the project owner can add members' });
  }
  try {
    const { email } = req.body;
    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res.status(404).json({ message: 'No user found with that email' });
    }

    const existing = await ProjectMember.findOne({
      where: { projectId: req.project.id, userId: user.id },
    });
    if (existing) {
      return res.status(409).json({ message: 'User is already a member of this project' });
    }

    await ProjectMember.create({ projectId: req.project.id, userId: user.id, role: 'member' });

    const io = req.app.get('io');
    await notifyUser(io, {
      userId: user.id,
      type: 'added_to_project',
      message: `You were added to the project "${req.project.name}"`,
      projectId: req.project.id,
    });
    io?.to(`project:${req.project.id}`).emit('project:member_added', { projectId: req.project.id, user: user.toSafeJSON() });

    res.status(201).json({ message: 'Member added', user: user.toSafeJSON() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error adding member' });
  }
});

// DELETE /api/projects/:id/members/:userId - remove a member (owner only)
router.delete('/:id/members/:userId', requireProjectMember, async (req, res) => {
  if (!req.isProjectOwner) {
    return res.status(403).json({ message: 'Only the project owner can remove members' });
  }
  try {
    if (req.params.userId === req.project.ownerId) {
      return res.status(400).json({ message: 'Cannot remove the project owner' });
    }
    await ProjectMember.destroy({ where: { projectId: req.project.id, userId: req.params.userId } });

    const io = req.app.get('io');
    io?.to(`project:${req.project.id}`).emit('project:member_removed', {
      projectId: req.project.id,
      userId: req.params.userId,
    });

    res.json({ message: 'Member removed' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error removing member' });
  }
});

module.exports = router;
