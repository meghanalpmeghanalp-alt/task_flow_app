require('dotenv').config();
const { sequelize, User, Project, ProjectMember, Task, Comment } = require('../models');

async function seed() {
  await sequelize.sync();

  console.log('Seeding demo data...');

  const [alice] = await User.findOrCreate({
    where: { email: 'alice@demo.com' },
    defaults: { name: 'Alice Chen', email: 'alice@demo.com', password: 'password123' },
  });
  const [bob] = await User.findOrCreate({
    where: { email: 'bob@demo.com' },
    defaults: { name: 'Bob Martinez', email: 'bob@demo.com', password: 'password123' },
  });
  const [carla] = await User.findOrCreate({
    where: { email: 'carla@demo.com' },
    defaults: { name: 'Carla Singh', email: 'carla@demo.com', password: 'password123' },
  });

  const [project] = await Project.findOrCreate({
    where: { name: 'Website Redesign' },
    defaults: {
      name: 'Website Redesign',
      description: 'Refresh the marketing site for the Q3 launch.',
      color: '#d1531f',
      ownerId: alice.id,
    },
  });

  for (const [user, role] of [[alice, 'owner'], [bob, 'member'], [carla, 'member']]) {
    await ProjectMember.findOrCreate({
      where: { projectId: project.id, userId: user.id },
      defaults: { projectId: project.id, userId: user.id, role },
    });
  }

  const sampleTasks = [
    { title: 'Audit current homepage copy', status: 'done', priority: 'medium', assigneeId: carla.id, position: 0 },
    { title: 'Design new hero section', status: 'in-progress', priority: 'high', assigneeId: bob.id, position: 0 },
    { title: 'Set up analytics events', status: 'in-progress', priority: 'low', assigneeId: alice.id, position: 1 },
    { title: 'Write launch announcement blog post', status: 'todo', priority: 'medium', assigneeId: carla.id, position: 0 },
    { title: 'QA on mobile breakpoints', status: 'todo', priority: 'high', assigneeId: null, position: 1 },
  ];

  for (const t of sampleTasks) {
    const [task] = await Task.findOrCreate({
      where: { projectId: project.id, title: t.title },
      defaults: { ...t, projectId: project.id, createdById: alice.id, description: '' },
    });
    if (t.title === 'Design new hero section') {
      await Comment.findOrCreate({
        where: { taskId: task.id, text: 'Let’s use the new brand palette here.' },
        defaults: { taskId: task.id, userId: alice.id, text: 'Let’s use the new brand palette here.' },
      });
    }
  }

  console.log('\nDone! Demo accounts (password: password123):');
  console.log('  alice@demo.com (owner)');
  console.log('  bob@demo.com');
  console.log('  carla@demo.com');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
