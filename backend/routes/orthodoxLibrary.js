const express = require('express');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const router = express.Router();
const LiturgicalBook = require('../models/LiturgicalBook');
const LiturgicalBlock = require('../models/LiturgicalBlock');
const VolunteerAssignment = require('../models/VolunteerAssignment');
const VolunteerProfile = require('../models/VolunteerProfile');
const emailService = require('../utils/emailService');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { authenticateVolunteer } = require('../middleware/volunteerAuth');

const activeAssignmentStatuses = ['assigned', 'in-progress'];
const authenticatedAdmin = [authenticateToken, authorizeRoles('admin', 'super-admin')];
const emailPattern = email => new RegExp(
  `^${String(email).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
  'i'
);
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

const notifyVolunteerOfAssignment = async (profile, assignment) => {
  const portalUrl = (process.env.VOLUNTEER_PORTAL_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const details = `${assignment.bookTitle} — ${assignment.sectionId}, verses ${assignment.startOrder}–${assignment.endOrder} (${assignment.language})`;
  try {
    await emailService.sendEmail({
      to: profile.email,
      subject: 'A new Orthodox Library volunteer task is assigned to you',
      text: `Hello ${profile.name}, a new task has been assigned to you: ${details}. Sign in to view it: ${portalUrl}/volunteer`,
      html: `<p>Hello ${escapeHtml(profile.name)},</p><p>A new task has been assigned to you:</p><p><strong>${escapeHtml(details)}</strong></p><p><a href="${portalUrl}/volunteer">Sign in to view your assignments</a></p>`
    });
    return true;
  } catch (error) {
    console.error('Volunteer task assignment email failed:', error);
    return false;
  }
};

const requireAdminForAllBooks = (req, res, next) => {
  if (req.query.all !== 'true') return next();
  return authenticateToken(req, res, () =>
    authorizeRoles('admin', 'super-admin')(req, res, next)
  );
};

const requireBookContentAccess = async (req, res, next) => {
  try {
    const book = await LiturgicalBook.findById(req.params.bookId);
    if (!book) return res.status(404).json({ success: false, message: 'Book not found' });
    req.libraryBook = book;
    if (book.status === 'published') return next();

    const authorization = req.headers.authorization || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    const decoded = token ? jwt.decode(token) : null;
    if (decoded && decoded.type === 'volunteer') {
      return authenticateVolunteer(req, res, async () => {
        try {
          const assignments = await VolunteerAssignment.find({
            bookId: String(book._id),
            volunteerEmail: emailPattern(req.volunteer.email),
            status: { $in: activeAssignmentStatuses }
          }).select('sectionId startOrder endOrder');
          if (assignments.length === 0) {
            return res.status(403).json({ success: false, message: 'No active assignment grants access to this book' });
          }
          req.volunteerBookAssignments = assignments;
          return next();
        } catch (error) {
          console.error('Volunteer book access lookup error:', error);
          return res.status(500).json({ success: false, message: 'Could not verify assignment access' });
        }
      });
    }

    return authenticateToken(req, res, () =>
      authorizeRoles('admin', 'super-admin')(req, res, next)
    );
  } catch (error) {
    console.error('Book access check error:', error);
    return res.status(500).json({ success: false, message: 'Could not verify book access' });
  }
};

// ── BOOKS ──────────────────────────────────────────────────────────────────

router.get('/books', requireAdminForAllBooks, async (req, res) => {
  try {
    const { type, status, category, all } = req.query;
    const filter = { tradition: 'eritrean-orthodox' };
    if (type)     filter.type     = type;
    if (category) filter.category = category;

    // 'all' param (admin only) — skip status filter
    // Otherwise default to published so public users never see drafts
    if (all !== 'true') {
      filter.status = 'published';
    } else if (status) {
      filter.status = status;
    }

    const books = await LiturgicalBook.find(filter).select('-__v');
    res.json({ success: true, count: books.length, data: books });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching books', error: error.message });
  }
});

router.get('/books/:bookId', requireBookContentAccess, async (req, res) => {
  try {
    const book = req.libraryBook;
    res.json({ success: true, data: book });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching book', error: error.message });
  }
});

router.get('/books/:bookId/blocks', requireBookContentAccess, async (req, res) => {
  try {
    const { sectionId, subtitle, type, role } = req.query;
    const filter = { bookId: req.params.bookId };
    if (sectionId) filter.sectionId = sectionId;
    if (subtitle)  filter.subtitle  = subtitle;
    if (type)      filter.type      = type;
    if (role)      filter.role      = role;
    if (req.volunteerBookAssignments) {
      filter.$or = req.volunteerBookAssignments.map(assignment => ({
        sectionId: assignment.sectionId,
        order: { $gte: assignment.startOrder, $lte: assignment.endOrder }
      }));
    }

    // Cosmos DB only supports composite index sorts when the index is explicitly
    // created in the portal. Use single-field sort on _id (always available)
    // when querying a specific section, or sort by order when section is filtered.
    const sort = sectionId
      ? { order: 1 }           // single field — always works
      : { _id: 1 };            // full-book fetch — stable insertion order

    const blocks = await LiturgicalBlock.find(filter)
      .sort(sort)
      .select('-__v')
      .lean();

    res.json({ success: true, count: blocks.length, data: blocks });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching blocks', error: error.message });
  }
});

router.get('/books/:bookId/sections', requireBookContentAccess, async (req, res) => {
  try {
    const filter = { bookId: req.params.bookId };
    if (req.volunteerBookAssignments) {
      filter.$or = req.volunteerBookAssignments.map(assignment => ({
        sectionId: assignment.sectionId,
        order: { $gte: assignment.startOrder, $lte: assignment.endOrder }
      }));
    }
    const sections = await LiturgicalBlock.distinct('sectionId', filter);
    res.json({ success: true, count: sections.length, data: sections });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching sections', error: error.message });
  }
});

// GET /api/orthodox-library/books/:bookId/structure - sections + subtitles tree
router.get('/books/:bookId/structure', requireBookContentAccess, async (req, res) => {
  try {
    const filter = { bookId: req.params.bookId };
    if (req.volunteerBookAssignments) {
      filter.$or = req.volunteerBookAssignments.map(assignment => ({
        sectionId: assignment.sectionId,
        order: { $gte: assignment.startOrder, $lte: assignment.endOrder }
      }));
    }
    const blocks = await LiturgicalBlock.find(
      filter,
      { sectionId: 1, subtitle: 1, order: 1 }
    );

    // Build tree: { sectionId: { subtitle: { min, max } } }
    const tree = {};
    for (const b of blocks) {
      const sec = b.sectionId;
      const sub = b.subtitle || '';
      if (!tree[sec]) tree[sec] = {};
      if (!tree[sec][sub]) tree[sec][sub] = { min: b.order, max: b.order };
      else {
        tree[sec][sub].min = Math.min(tree[sec][sub].min, b.order);
        tree[sec][sub].max = Math.max(tree[sec][sub].max, b.order);
      }
    }

    const sections = Object.keys(tree).map(sec => ({
      sectionId: sec,
      subtitles: Object.entries(tree[sec]).map(([name, range]) => ({
        name,
        startVerse: range.min,
        endVerse:   range.max,
        verseCount: range.max - range.min + 1
      }))
    }));

    res.json({ success: true, data: sections });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching structure', error: error.message });
  }
});

// POST /api/orthodox-library/books - Create new book (admin only)
router.post('/books', authenticateToken, authorizeRoles('admin', 'super-admin'), async (req, res) => {
  try {
    const { title, titleGez, titleTi, description, category, type, tradition, languages, status, featured, tags } = req.body;
    if (!title || !type) {
      return res.status(400).json({ success: false, message: 'title and type are required' });
    }
    const book = new LiturgicalBook({
      title, titleGez, titleTi, description,
      category: category || 'other',
      type,
      tradition: tradition || 'eritrean-orthodox',
      languages: languages || [],
      status: status || 'draft',
      featured: featured || false,
      tags: tags || [],
      blockCount: 0,
      createdBy: req.user?.name || 'admin',
    });
    await book.save();
    res.status(201).json({ success: true, data: book });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error creating book', error: error.message });
  }
});

// PUT /api/orthodox-library/books/:bookId - Update book (admin only)
router.put('/books/:bookId', authenticateToken, authorizeRoles('admin', 'super-admin'), async (req, res) => {
  try {
    const allowed = ['title', 'titleGez', 'titleTi', 'description', 'status',
                     'featured', 'languages', 'type', 'category', 'tags'];
    const update = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) update[key] = req.body[key];
    }
    update.updatedAt = new Date();
    const book = await LiturgicalBook.findByIdAndUpdate(
      req.params.bookId, update, { new: true, runValidators: true }
    );
    if (!book) return res.status(404).json({ success: false, message: 'Book not found' });
    res.json({ success: true, data: book });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error updating book', error: error.message });
  }
});

// PUT /api/orthodox-library/books/:bookId/languages - Update book languages
router.put('/books/:bookId/languages', ...authenticatedAdmin, async (req, res) => {
  try {
    const { languages } = req.body;
    if (!Array.isArray(languages)) {
      return res.status(400).json({ success: false, message: 'languages must be an array' });
    }
    const book = await LiturgicalBook.findByIdAndUpdate(
      req.params.bookId,
      { languages, updatedAt: new Date() },
      { new: true }
    );
    if (!book) return res.status(404).json({ success: false, message: 'Book not found' });
    res.json({ success: true, data: book });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error updating languages', error: error.message });
  }
});

// ── BLOCKS ─────────────────────────────────────────────────────────────────

// Volunteer submissions are limited to the assigned task and verified identity.
router.post('/blocks/bulk', authenticateVolunteer, async (req, res) => {
  try {
    const { assignmentId, blocks } = req.body || {};
    if (!Array.isArray(blocks) || blocks.length === 0) {
      return res.status(400).json({ success: false, message: 'Blocks array is required' });
    }
    if (typeof assignmentId !== 'string' || !assignmentId) {
      return res.status(400).json({ success: false, message: 'assignmentId is required' });
    }

    const assignment = await VolunteerAssignment.findOne({
      assignmentId,
      volunteerEmail: emailPattern(req.volunteer.email)
    });
    if (!assignment) return res.status(404).json({ success: false, message: 'Assigned task not found' });
    if (assignment.mode !== 'entry' || !activeAssignmentStatuses.includes(assignment.status)) {
      return res.status(409).json({ success: false, message: 'This task cannot accept an entry submission' });
    }

    const expectedCount = assignment.endOrder - assignment.startOrder + 1;
    if (blocks.length !== expectedCount) {
      return res.status(400).json({ success: false, message: 'Submission must include every block in the assigned range' });
    }
    const existingBlockCount = await LiturgicalBlock.countDocuments({
      bookId: assignment.bookId,
      sectionId: assignment.sectionId,
      order: { $gte: assignment.startOrder, $lte: assignment.endOrder }
    });
    if (existingBlockCount > 0) {
      return res.status(409).json({
        success: false,
        message: 'This range already contains content. Create a review task instead of an entry task.'
      });
    }

    const allowedTypes = ['dialogue', 'hymn', 'prayer', 'reading', 'rubric', 'instruction', 'response', 'verse'];
    const allowedLanguages = assignment.language === 'all'
      ? ['gez', 'ti', 'en']
      : [assignment.language];
    const seenOrders = new Set();
    const enteredAt = new Date();
    const normalised = [];
    for (const block of blocks) {
      if (!block || !Number.isInteger(block.order) ||
          block.order < assignment.startOrder || block.order > assignment.endOrder ||
          seenOrders.has(block.order) || !allowedTypes.includes(block.type) ||
          typeof block.role !== 'string' || block.role.length > 100 ||
          typeof block.isRubric !== 'boolean' ||
          !block.translations || typeof block.translations !== 'object' ||
          Array.isArray(block.translations)) {
        return res.status(400).json({ success: false, message: 'Submission contains invalid block data' });
      }
      const translations = {};
      for (const [language, text] of Object.entries(block.translations)) {
        if (!allowedLanguages.includes(language) || typeof text !== 'string' || text.length > 30000) {
          return res.status(400).json({ success: false, message: 'Submission contains invalid translation data' });
        }
        translations[language] = text;
      }
      if (!Object.values(translations).some(text => text.trim())) {
        return res.status(400).json({ success: false, message: 'Each submitted block must contain text' });
      }
      seenOrders.add(block.order);
      normalised.push({
        blockId: `${assignment.bookId}-${assignment.sectionId}-${block.order}-${crypto.randomBytes(8).toString('hex')}`,
        bookId: assignment.bookId,
        sectionId: assignment.sectionId,
        subtitle: assignment.subtitle || '',
        order: block.order,
        type: block.type,
        role: block.role,
        translations,
        isRubric: block.isRubric,
        isResponsive: false,
        metadata: {
          enteredBy: req.volunteer.name,
          language: assignment.language,
          enteredAt
        }
      });
    }
    if (seenOrders.size !== expectedCount) {
      return res.status(400).json({ success: false, message: 'Submission does not cover the assigned range' });
    }

    const result = await LiturgicalBlock.insertMany(normalised, { ordered: false });

    const count = await LiturgicalBlock.countDocuments({ bookId: assignment.bookId });
    await LiturgicalBook.findByIdAndUpdate(assignment.bookId, { blockCount: count, updatedAt: new Date() });
    assignment.status = 'completed';
    assignment.progress.completedBlocks = expectedCount;
    assignment.completedAt = new Date();
    await assignment.save();

    res.status(201).json({ success: true, count: result.length, data: result });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error bulk creating blocks', error: error.message });
  }
});

// Single block - admin only
router.post('/blocks', authenticateToken, authorizeRoles('admin', 'super-admin'), async (req, res) => {
  try {
    const block = new LiturgicalBlock({ ...req.body });
    await block.save();

    // Keep blockCount in sync
    const count = await LiturgicalBlock.countDocuments({ bookId: block.bookId });
    await LiturgicalBook.findByIdAndUpdate(block.bookId, { blockCount: count, updatedAt: new Date() });

    res.status(201).json({ success: true, data: block });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error creating block', error: error.message });
  }
});

router.put('/blocks/:blockId', authenticateToken, authorizeRoles('admin', 'super-admin'), async (req, res) => {
  try {
    const block = await LiturgicalBlock.findOneAndUpdate(
      { blockId: req.params.blockId },
      { ...req.body, updatedAt: new Date() },
      { new: true, runValidators: true }
    );
    if (!block) return res.status(404).json({ success: false, message: 'Block not found' });
    res.json({ success: true, data: block });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error updating block', error: error.message });
  }
});

router.delete('/blocks/:blockId', authenticateToken, authorizeRoles('admin', 'super-admin'), async (req, res) => {
  try {
    const block = await LiturgicalBlock.findOneAndDelete({ blockId: req.params.blockId });
    if (!block) return res.status(404).json({ success: false, message: 'Block not found' });
    res.json({ success: true, message: 'Block deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error deleting block', error: error.message });
  }
});

// ── ASSIGNMENTS ────────────────────────────────────────────────────────────

// GET all assignments (admin - filter by status/bookId/category/volunteer)
router.get('/assignments', ...authenticatedAdmin, async (req, res) => {
  try {
    const { status, volunteerEmail, bookId, category } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (volunteerEmail) filter.volunteerEmail = volunteerEmail;
    if (bookId) filter.bookId = bookId;
    if (category) filter.category = category;
    const assignments = await VolunteerAssignment.find(filter).sort({ _id: -1 }).select('-__v');
    res.json({ success: true, count: assignments.length, data: assignments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET volunteer's own tasks
router.get('/assignments/my', authenticateVolunteer, async (req, res) => {
  try {
    const assignments = await VolunteerAssignment.find({
      volunteerEmail: emailPattern(req.volunteer.email),
      status: { $in: ['assigned', 'in-progress', 'completed', 'verified'] }
    }).select('-__v');
    res.json({ success: true, count: assignments.length, data: assignments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Volunteers submit review suggestions; imported blocks are changed only after admin approval.
router.post('/assignments/:assignmentId/submissions', authenticateVolunteer, async (req, res) => {
  try {
    const { changes } = req.body || {};
    if (!Array.isArray(changes)) {
      return res.status(400).json({ success: false, message: 'changes are required' });
    }

    const assignment = await VolunteerAssignment.findOne({
      assignmentId: req.params.assignmentId,
      volunteerEmail: emailPattern(req.volunteer.email)
    });
    if (!assignment) return res.status(404).json({ success: false, message: 'Task not found' });
    if (assignment.mode !== 'review' || assignment.language === 'all') {
      return res.status(400).json({ success: false, message: 'This task is not configured for language review' });
    }
    if (!['assigned', 'in-progress'].includes(assignment.status)) {
      return res.status(409).json({ success: false, message: 'This task cannot accept a submission in its current state' });
    }
    if (changes.length > assignment.progress.totalBlocks) {
      return res.status(400).json({ success: false, message: 'Submission exceeds the assigned block range' });
    }

    const seenBlockIds = new Set();
    for (const change of changes) {
      if (!change || typeof change !== 'object' ||
          typeof change.blockId !== 'string' || !change.blockId ||
          seenBlockIds.has(change.blockId) ||
          !Number.isInteger(change.order) ||
          change.order < assignment.startOrder || change.order > assignment.endOrder ||
          typeof change.text !== 'string' || change.text.length > 30000 ||
          typeof change.role !== 'string' || change.role.length > 100 ||
          typeof change.type !== 'string' ||
          typeof change.isRubric !== 'boolean') {
        return res.status(400).json({ success: false, message: 'Submission contains invalid block changes' });
      }
      seenBlockIds.add(change.blockId);
    }

    const blocks = await LiturgicalBlock.find({
      blockId: { $in: [...seenBlockIds] },
      bookId: assignment.bookId,
      sectionId: assignment.sectionId,
      order: { $gte: assignment.startOrder, $lte: assignment.endOrder }
    });
    if (blocks.length !== changes.length) {
      return res.status(400).json({ success: false, message: 'Submission includes blocks outside the assigned range' });
    }

    const blocksById = new Map(blocks.map(block => [block.blockId, block]));
    const allowedTypes = ['dialogue', 'hymn', 'prayer', 'reading', 'rubric', 'instruction', 'response', 'verse'];
    const submittedChanges = [];
    for (const change of changes) {
      const block = blocksById.get(change.blockId);
      if (!block || block.order !== change.order || !allowedTypes.includes(change.type)) {
        return res.status(400).json({ success: false, message: 'Submission contains an invalid block or type' });
      }
      const originalText = block.translations && typeof block.translations.get === 'function'
        ? block.translations.get(assignment.language) || ''
        : (block.translations && block.translations[assignment.language]) || '';
      submittedChanges.push({
        blockId: block.blockId,
        order: block.order,
        language: assignment.language,
        originalText,
        proposedText: change.text,
        originalRole: block.role || '',
        proposedRole: change.role,
        originalType: block.type || 'verse',
        proposedType: change.type,
        originalIsRubric: Boolean(block.isRubric),
        proposedIsRubric: change.isRubric
      });
    }

    assignment.submittedChanges = submittedChanges;
    assignment.status = 'completed';
    assignment.progress.completedBlocks = assignment.progress.totalBlocks;
    assignment.completedAt = new Date();
    await assignment.save();
    res.json({ success: true, data: assignment });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET task board for a book
router.get('/assignments/book/:bookId/progress', ...authenticatedAdmin, async (req, res) => {
  try {
    const assignments = await VolunteerAssignment.find({ bookId: req.params.bookId })
      .sort({ _id: 1 }); // single field — Cosmos DB safe
    const summary = {
      total:      assignments.length,
      unassigned: assignments.filter(a => a.status === 'unassigned').length,
      assigned:   assignments.filter(a => a.status === 'assigned').length,
      inProgress: assignments.filter(a => a.status === 'in-progress').length,
      completed:  assignments.filter(a => a.status === 'completed').length,
      verified:   assignments.filter(a => a.status === 'verified').length,
    };
    res.json({ success: true, summary, data: assignments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST create single task (volunteer optional)
router.post('/assignments', ...authenticatedAdmin, async (req, res) => {
  try {
    const { bookId, bookTitle, category, sectionId, startOrder, endOrder, language, mode,
            volunteerEmail, volunteerName, notes } = req.body;
    if (!bookId || !bookTitle || !sectionId || !Number.isInteger(startOrder) ||
        !Number.isInteger(endOrder) || startOrder < 1 || endOrder < startOrder) {
      return res.status(400).json({ success: false, message: 'bookId, bookTitle, sectionId, startOrder, endOrder required' });
    }
    if (mode && !['entry', 'review'].includes(mode)) {
      return res.status(400).json({ success: false, message: 'mode must be entry or review' });
    }
    if ((mode || 'entry') === 'review' && (!language || language === 'all')) {
      return res.status(400).json({ success: false, message: 'Review tasks require one language' });
    }
    const totalBlocks = endOrder - startOrder + 1;
    if (Boolean(volunteerEmail) !== Boolean(volunteerName)) {
      return res.status(400).json({ success: false, message: 'Both volunteerEmail and volunteerName are required when assigning a task' });
    }
    const hasVolunteer = Boolean(volunteerEmail);
    let activeVolunteer = null;
    if (hasVolunteer) {
      activeVolunteer = await VolunteerProfile.findOne({
        email: String(volunteerEmail).trim().toLowerCase(),
        status: 'active',
        emailVerifiedAt: { $ne: null }
      });
      if (!activeVolunteer) {
        return res.status(400).json({ success: false, message: 'Only an approved volunteer with a verified email can be assigned' });
      }
    }
    const assignment = new VolunteerAssignment({
      assignmentId: `task-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      bookId, bookTitle,
      category: category || 'other',
      sectionId, startOrder, endOrder,
      language: language || 'all',
      mode: mode || 'entry',
      volunteerEmail: hasVolunteer ? activeVolunteer.email : null,
      volunteerName:  hasVolunteer ? activeVolunteer.name  : null,
      status: hasVolunteer ? 'assigned' : 'unassigned',
      assignedAt: hasVolunteer ? new Date() : null,
      progress: { completedBlocks: 0, totalBlocks },
      notes
    });
    await assignment.save();
    const notificationSent = hasVolunteer
      ? await notifyVolunteerOfAssignment(activeVolunteer, assignment)
      : null;
    res.status(201).json({
      success: true,
      data: assignment,
      notificationSent,
      message: notificationSent === false ? 'Task assigned, but the volunteer notification email could not be sent.' : undefined
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST bulk create tasks (splits a section into N equal tasks)
router.post('/assignments/bulk', ...authenticatedAdmin, async (req, res) => {
  try {
    const { bookId, bookTitle, category, sectionId, language, mode, totalVerses, taskCount, notes } = req.body;
    if (!bookId || !bookTitle || !sectionId || !Number.isInteger(totalVerses) ||
        !Number.isInteger(taskCount) || totalVerses < 1 || taskCount < 1) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }
    if (mode && !['entry', 'review'].includes(mode)) {
      return res.status(400).json({ success: false, message: 'mode must be entry or review' });
    }
    if ((mode || 'entry') === 'review' && (!language || language === 'all')) {
      return res.status(400).json({ success: false, message: 'Review tasks require one language' });
    }
    const versesPerTask = Math.ceil(totalVerses / taskCount);
    const tasks = [];
    for (let i = 0; i < taskCount; i++) {
      const startOrder = i * versesPerTask + 1;
      const endOrder = Math.min((i + 1) * versesPerTask, totalVerses);
      tasks.push({
        assignmentId: `task-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 5)}`,
        bookId, bookTitle,
        category: category || 'other',
        sectionId, startOrder, endOrder,
        language: language || 'all',
        mode: mode || 'entry',
        volunteerEmail: null, volunteerName: null,
        status: 'unassigned',
        progress: { completedBlocks: 0, totalBlocks: endOrder - startOrder + 1 },
        notes
      });
    }
    const result = await VolunteerAssignment.insertMany(tasks);
    res.status(201).json({ success: true, count: result.length, data: result });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT assign volunteer to existing task
router.put('/assignments/:assignmentId/assign', ...authenticatedAdmin, async (req, res) => {
  try {
    const { volunteerEmail, volunteerName } = req.body;
    if (!volunteerEmail || !volunteerName) {
      return res.status(400).json({ success: false, message: 'volunteerEmail and volunteerName required' });
    }
    const volunteer = await VolunteerProfile.findOne({
      email: String(volunteerEmail).trim().toLowerCase(),
      status: 'active',
      emailVerifiedAt: { $ne: null }
    });
    if (!volunteer) {
      return res.status(400).json({ success: false, message: 'Only an approved volunteer with a verified email can be assigned' });
    }
    const assignment = await VolunteerAssignment.findOneAndUpdate(
      { assignmentId: req.params.assignmentId },
      { volunteerEmail: volunteer.email, volunteerName: volunteer.name, status: 'assigned', assignedAt: new Date(), updatedAt: new Date() },
      { new: true }
    );
    if (!assignment) return res.status(404).json({ success: false, message: 'Task not found' });
    const notificationSent = await notifyVolunteerOfAssignment(volunteer, assignment);
    res.json({
      success: true,
      data: assignment,
      notificationSent,
      message: notificationSent ? 'Task assigned and volunteer notified.' : 'Task assigned, but the volunteer notification email could not be sent.'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT update status and progress
router.put('/assignments/:assignmentId/status', authenticateVolunteer, async (req, res) => {
  try {
    const { status } = req.body || {};
    if (status !== 'in-progress') {
      return res.status(400).json({ success: false, message: 'Volunteers can only mark an assigned task in progress; submission completes it' });
    }
    const assignment = await VolunteerAssignment.findOne({
      assignmentId: req.params.assignmentId,
      volunteerEmail: emailPattern(req.volunteer.email)
    });
    if (!assignment) return res.status(404).json({ success: false, message: 'Task not found' });
    if (!['assigned', 'in-progress'].includes(assignment.status)) {
      return res.status(409).json({ success: false, message: 'This task cannot be started in its current state' });
    }
    assignment.status = 'in-progress';
    assignment.startedAt = assignment.startedAt || new Date();
    assignment.updatedAt = new Date();
    await assignment.save();
    res.json({ success: true, data: assignment });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin approval is the only path that applies volunteer review suggestions to imported blocks.
router.put('/assignments/:assignmentId/review', authenticateToken, authorizeRoles('admin', 'super-admin'), async (req, res) => {
  try {
    const { decision } = req.body;
    if (!['approve', 'reject'].includes(decision)) {
      return res.status(400).json({ success: false, message: 'decision must be approve or reject' });
    }
    const assignment = await VolunteerAssignment.findOne({ assignmentId: req.params.assignmentId });
    if (!assignment) return res.status(404).json({ success: false, message: 'Task not found' });
    if (assignment.mode !== 'review' || assignment.status !== 'completed') {
      return res.status(409).json({ success: false, message: 'Task has no review submission to process' });
    }

    if (decision === 'reject') {
      assignment.submittedChanges = [];
      assignment.status = 'assigned';
      assignment.progress.completedBlocks = 0;
      assignment.completedAt = null;
      await assignment.save();
      return res.json({ success: true, data: assignment });
    }

    const changes = assignment.submittedChanges || [];
    const blocks = [];
    for (const change of changes) {
      const block = await LiturgicalBlock.findOne({
        blockId: change.blockId,
        bookId: assignment.bookId,
        sectionId: assignment.sectionId,
        order: change.order
      });
      if (!block || change.order < assignment.startOrder || change.order > assignment.endOrder ||
          change.language !== assignment.language) {
        return res.status(409).json({ success: false, message: 'A submitted block no longer matches this task range' });
      }
      blocks.push({ block, change });
    }

    for (const { block, change } of blocks) {
      if (block.translations && typeof block.translations.set === 'function') {
        block.translations.set(change.language, change.proposedText);
      } else {
        block.translations = { ...(block.translations || {}), [change.language]: change.proposedText };
      }
      block.role = change.proposedRole;
      block.type = change.proposedType;
      block.isRubric = change.proposedIsRubric;
      block.metadata = block.metadata || {};
      block.metadata.verifiedBy = req.user?.name || 'admin';
      block.metadata.verifiedAt = new Date();
      await block.save();
    }

    assignment.status = 'verified';
    assignment.progress.completedBlocks = assignment.progress.totalBlocks;
    await assignment.save();
    res.json({ success: true, data: assignment });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE task
router.delete('/assignments/:assignmentId', ...authenticatedAdmin, async (req, res) => {
  try {
    const assignment = await VolunteerAssignment.findOneAndDelete({ assignmentId: req.params.assignmentId });
    if (!assignment) return res.status(404).json({ success: false, message: 'Task not found' });
    res.json({ success: true, message: 'Task deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
