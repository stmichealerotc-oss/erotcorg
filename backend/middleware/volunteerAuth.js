const jwt = require('jsonwebtoken');
const VolunteerProfile = require('../models/VolunteerProfile');

const emailPattern = email => new RegExp(
  `^${String(email).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
  'i'
);

const authenticateVolunteer = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ success: false, message: 'Volunteer sign-in is required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'stmichael-church',
      audience: 'volunteer-portal'
    });
    if (decoded.type !== 'volunteer' || typeof decoded.email !== 'string') {
      return res.status(401).json({ success: false, message: 'Invalid volunteer access token' });
    }

    const profile = await VolunteerProfile.findOne({
      email: emailPattern(decoded.email),
      status: 'active',
      emailVerifiedAt: { $ne: null }
    });
    if (!profile) {
      return res.status(403).json({ success: false, message: 'Volunteer access is not active' });
    }

    req.volunteer = profile;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
      return res.status(401).json({ success: false, message: 'Volunteer access link expired or invalid. Request a new one.' });
    }
    console.error('Volunteer authentication error:', error);
    return res.status(500).json({ success: false, message: 'Unable to verify volunteer access' });
  }
};

module.exports = { authenticateVolunteer };
