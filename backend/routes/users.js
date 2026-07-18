const express = require('express');
const { Op } = require('sequelize');
const { User } = require('../models');
const { protect } = require('../middleware/auth');

const router = express.Router();

// GET /api/users/search?q=jane
router.get('/search', protect, async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.json({ users: [] });

    const users = await User.findAll({
      where: {
        [Op.or]: [
          { name: { [Op.like]: `%${q}%` } },
          { email: { [Op.like]: `%${q}%` } },
        ],
      },
      limit: 10,
    });

    res.json({ users: users.map((u) => u.toSafeJSON()) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error searching users' });
  }
});

module.exports = router;
