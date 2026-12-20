const express = require('express');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const VolunteerProfile = require('../models/VolunteerProfile');
const emailService = require('../utils/emailService');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { authenticateVolunteer } = require('../middleware/volunteerAuth');

const router = express.Router();
const linkRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' }
});

const normalizeEmail = email => String(email || '').trim().toLowerCase();
const emailPattern = email => new RegExp(
  `^${normalizeEmail(email).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
  'i'
);
const hashToken = token => crypto.createHash('sha256').update(token).digest('hex');
const createToken = () => crypto.randomBytes(32).toString('hex');
const portalUrl = () => (process.env.VOLUNTEER_PORTAL_URL || 'http://localhost:3000').replace(/\/+$/, '');
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

const sendVerificationEmail = async profile => {
  const token = createToken();
  profile.emailVerificationTokenHash = hashToken(token);
  profile.emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await profile.save();

  const link = `${portalUrl()}/volunteer?verify=${encodeURIComponent(token)}`;
  await emailService.sendEmail({
    to: profile.email,
    subject: 'Verify your Orthodox Library volunteer email',
    text: `Hello ${profile.name}, verify your email address using this link: ${link}\n\nThe link expires in 24 hours.`,
    html: `<p>Hello ${escapeHtml(profile.name)},</p><p>Please verify your email address to complete your Orthodox Library volunteer registration.</p><p><a href="${link}">Verify email address</a></p><p>This link expires in 24 hours. After verification, an administrator will review your registration.</p>`
  });
};

const sendAccessEmail = async (profile, approved = false) => {
  const token = createToken();
  profile.accessLinkTokenHash = hashToken(token);
  profile.accessLinkExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await profile.save();

  const link = `${portalUrl()}/volunteer?access=${encodeURIComponent(token)}`;
  await emailService.sendEmail({
    to: profile.email,
    subject: approved ? 'Your Orthodox Library volunteer application is approved' : 'Your Orthodox Library volunteer sign-in link',
    text: `Hello ${profile.name}, ${approved ? 'your volunteer application has been approved. ' : ''}use this one-time link to sign in: ${link}\n\nThe link expires in 15 minutes.`,
    html: `<p>Hello ${escapeHtml(profile.name)},</p><p>${approved ? 'Your volunteer application has been approved. ' : ''}Use this one-time link to sign in to your volunteer portal:</p><p><a href="${link}">Sign in to the Volunteer Portal</a></p><p>This link expires in 15 minutes and can only be used once.</p>`
  });
};

const emailError = (res, error, operation) => {
  console.error(`Volunteer ${operation} email failed:`, error);
  return res.status(503).json({
    success: false,
    code: 'EMAIL_DELIVERY_FAILED',
    message: 'Your request could not be emailed right now. Please try again later.'
  });
};

// Self-registration creates a pending profile; it cannot change an existing profile or its status.
router.post('/register', linkRequestLimiter, async (req, res) => {
  try {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = normalizeEmail(body.email);
    if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'A valid name and email address are required' });
    }
    if (!Array.isArray(body.languages) || body.languages.length === 0 ||
        !Array.isArray(body.expertise) || body.expertise.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one language and one area of expertise' });
    }

    const existing = await VolunteerProfile.findOne({ email: emailPattern(email) });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'This email is already registered. Use the Volunteer Portal to resend verification or request a sign-in link.'
      });
    }

    const profile = new VolunteerProfile({
      name,
      email,
      phone: body.phone,
      location: body.location,
      languages: body.languages,
      languageProficiency: body.languageProficiency,
      expertise: body.expertise,
      hoursPerWeek: body.hoursPerWeek,
      taskSizePreference: body.taskSizePreference,
      availability: body.availability,
      notes: body.notes,
      status: 'pending'
    });
    await profile.save();

    try {
      await sendVerificationEmail(profile);
    } catch (error) {
      return emailError(res, error, 'verification');
    }

    return res.status(201).json({
      success: true,
      message: 'Registration received. Check your email to verify your address; an administrator will then review your profile.'
    });
  } catch (error) {
    console.error('Volunteer registration error:', error);
    return res.status(500).json({ success: false, message: 'Registration could not be completed' });
  }
});

router.post('/verification/request', linkRequestLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }
    const profile = await VolunteerProfile.findOne({ email: emailPattern(email) });
    if (profile && !profile.emailVerifiedAt) {
      try {
        await sendVerificationEmail(profile);
      } catch (error) {
        return emailError(res, error, 'verification');
      }
    }
    return res.json({
      success: true,
      message: 'If this address has an unverified volunteer registration, a verification link has been sent.'
    });
  } catch (error) {
    console.error('Volunteer verification request error:', error);
    return res.status(500).json({ success: false, message: 'Verification request could not be completed' });
  }
});

router.post('/verification/verify', async (req, res) => {
  try {
    const token = req.body?.token;
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({ success: false, message: 'Verification link is invalid or expired' });
    }
    const profile = await VolunteerProfile.findOne({
      emailVerificationTokenHash: hashToken(token),
      emailVerificationExpiresAt: { $gt: new Date() }
    }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');
    if (!profile) {
      return res.status(400).json({ success: false, message: 'Verification link is invalid or expired' });
    }
    profile.emailVerifiedAt = new Date();
    profile.emailVerificationTokenHash = null;
    profile.emailVerificationExpiresAt = null;
    await profile.save();
    return res.json({
      success: true,
      message: profile.status === 'active'
        ? 'Email verified. You can now request a volunteer sign-in link.'
        : 'Email verified. Your registration is waiting for administrator approval.'
    });
  } catch (error) {
    console.error('Volunteer email verification error:', error);
    return res.status(500).json({ success: false, message: 'Email verification could not be completed' });
  }
});

router.post('/access/request', linkRequestLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }
    const profile = await VolunteerProfile.findOne({
      email: emailPattern(email),
      status: 'active',
      emailVerifiedAt: { $ne: null }
    });
    if (profile) {
      try {
        await sendAccessEmail(profile);
      } catch (error) {
        return emailError(res, error, 'sign-in');
      }
    }
    return res.json({
      success: true,
      message: 'If your email is verified and your profile is approved, a one-time sign-in link has been sent.'
    });
  } catch (error) {
    console.error('Volunteer sign-in link request error:', error);
    return res.status(500).json({ success: false, message: 'Sign-in link request could not be completed' });
  }
});

router.post('/access/verify', async (req, res) => {
  try {
    const token = req.body?.token;
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({ success: false, message: 'Sign-in link is invalid or expired' });
    }
    const profile = await VolunteerProfile.findOne({
      accessLinkTokenHash: hashToken(token),
      accessLinkExpiresAt: { $gt: new Date() },
      status: 'active',
      emailVerifiedAt: { $ne: null }
    }).select('+accessLinkTokenHash +accessLinkExpiresAt');
    if (!profile) {
      return res.status(400).json({ success: false, message: 'Sign-in link is invalid or expired' });
    }

    const accessToken = jwt.sign(
      { type: 'volunteer', email: profile.email },
      process.env.JWT_SECRET,
      { expiresIn: '12h', issuer: 'stmichael-church', audience: 'volunteer-portal' }
    );
    profile.accessLinkTokenHash = null;
    profile.accessLinkExpiresAt = null;
    await profile.save();
    return res.json({
      success: true,
      token: accessToken,
      user: { name: profile.name, email: profile.email }
    });
  } catch (error) {
    console.error('Volunteer sign-in verification error:', error);
    return res.status(500).json({ success: false, message: 'Sign-in could not be completed' });
  }
});

router.get('/me', authenticateVolunteer, (req, res) => {
  res.json({
    success: true,
    data: { name: req.volunteer.name, email: req.volunteer.email }
  });
});

// Administrator roster and status management.
router.get('/', authenticateToken, authorizeRoles('admin', 'super-admin'), async (req, res) => {
  try {
    const { status, expertise, language } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (expertise) filter.expertise = expertise;
    if (language) filter.languages = language;

    const profiles = await VolunteerProfile.find(filter).sort({ _id: -1 }).select('-__v');
    return res.json({ success: true, count: profiles.length, data: profiles });
  } catch (error) {
    console.error('Volunteer roster error:', error);
    return res.status(500).json({ success: false, message: 'Could not load volunteer profiles' });
  }
});

router.put('/:email/status', authenticateToken, authorizeRoles('admin', 'super-admin'), async (req, res) => {
  try {
    const email = normalizeEmail(req.params.email);
    const { status } = req.body || {};
    if (!['pending', 'active', 'inactive'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid volunteer status' });
    }
    const profile = await VolunteerProfile.findOne({ email: emailPattern(email) });
    if (!profile) return res.status(404).json({ success: false, message: 'Profile not found' });
    if (status === 'active' && !profile.emailVerifiedAt) {
      return res.status(409).json({ success: false, message: 'The volunteer must verify their email before approval' });
    }
    profile.status = status;
    profile.updatedAt = new Date();
    await profile.save();
    if (status === 'active') {
      try {
        await sendAccessEmail(profile, true);
        return res.json({ success: true, data: profile, message: 'Volunteer approved and sign-in link emailed.' });
      } catch (error) {
        console.error('Volunteer approval email failed:', error);
        return res.json({
          success: true,
          data: profile,
          message: 'Volunteer approved, but the sign-in email could not be sent. Ask them to request a link from the Volunteer Portal.',
          notificationSent: false
        });
      }
    }
    return res.json({ success: true, data: profile });
  } catch (error) {
    console.error('Volunteer status update error:', error);
    return res.status(500).json({ success: false, message: 'Could not update volunteer status' });
  }
});

router.put('/:email/stats', authenticateToken, authorizeRoles('admin', 'super-admin'), async (req, res) => {
  try {
    const { tasksCompleted, blocksEntered } = req.body || {};
    for (const value of [tasksCompleted, blocksEntered]) {
      if (value !== undefined && (!Number.isInteger(value) || value < 0)) {
        return res.status(400).json({ success: false, message: 'Stats must be non-negative whole numbers' });
      }
    }

    const profile = await VolunteerProfile.findOne({ email: emailPattern(req.params.email) });
    if (!profile) return res.status(404).json({ success: false, message: 'Profile not found' });
    if (tasksCompleted !== undefined) profile.stats.tasksCompleted += tasksCompleted;
    if (blocksEntered !== undefined) profile.stats.blocksEntered += blocksEntered;
    profile.updatedAt = new Date();
    await profile.save();
    return res.json({ success: true, data: profile });
  } catch (error) {
    console.error('Volunteer stats update error:', error);
    return res.status(500).json({ success: false, message: 'Could not update volunteer statistics' });
  }
});

module.exports = router;
