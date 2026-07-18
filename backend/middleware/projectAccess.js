const { Project, ProjectMember } = require('../models');

// Ensures the logged-in user is either the owner or a member of the project
// referenced by req.params.projectId (or req.params.id, used on /projects/:id routes).
const requireProjectMember = async (req, res, next) => {
  try {
    const projectId = req.params.projectId || req.params.id;
    const project = await Project.findByPk(projectId);

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const isOwner = project.ownerId === req.user.id;
    const membership = await ProjectMember.findOne({
      where: { projectId, userId: req.user.id },
    });

    if (!isOwner && !membership) {
      return res.status(403).json({ message: 'You do not have access to this project' });
    }

    req.project = project;
    req.isProjectOwner = isOwner;
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = { requireProjectMember };
