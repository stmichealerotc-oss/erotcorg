const express = require('express');
const router = express.Router();
const PublicAnnouncement = require('../models/PublicAnnouncement');
const { authenticateToken } = require('../middleware/auth');
const { authorizeModulePermission } = require('../middleware/modulePermissions');

router.get('/', async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const announcements = await PublicAnnouncement.find()
      .sort({ publishedAt: -1, _id: -1 })
      .limit(limit)
      .select('title body publishedAt createdAt');

    res.json({ success: true, announcements });
  } catch (error) {
    console.error('Failed to load public announcements:', error);
    res.status(500).json({ success: false, error: 'Failed to load announcements' });
  }
});

router.post('/', authenticateToken, authorizeModulePermission('websiteAnnouncements', 'create'), async (req, res) => {
  try {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const body = typeof req.body.body === 'string' ? req.body.body.trim() : '';

    if (!title || !body) {
      return res.status(400).json({ success: false, error: 'Title and message are required.' });
    }
    if (title.length > 100) {
      return res.status(400).json({ success: false, error: 'Title must be 100 characters or fewer.' });
    }
    if (body.length > 5000) {
      return res.status(400).json({ success: false, error: 'Message must be 5000 characters or fewer.' });
    }

    const announcement = await PublicAnnouncement.create({
      title,
      body,
      publishedBy: req.user.id,
    });

    res.status(201).json({ success: true, announcement });
  } catch (error) {
    console.error('Failed to publish public announcement:', error);
    res.status(500).json({ success: false, error: 'Failed to publish announcement' });
  }
});

module.exports = router;
