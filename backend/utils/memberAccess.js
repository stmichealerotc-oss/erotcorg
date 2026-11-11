const Member = require('../models/Member');

const SELF_SERVICE_ROLES = new Set(['member', 'visitor']);

function isSelfServiceRole(role) {
  return SELF_SERVICE_ROLES.has(role);
}

async function findMemberForUser(user) {
  const email = String(user?.email || '').trim();
  if (!email) {
    const error = new Error('Your account does not have an email address linked to a member profile.');
    error.code = 'MEMBER_PROFILE_NOT_LINKED';
    error.statusCode = 404;
    throw error;
  }

  const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = await Member.find({
    email: { $regex: `^${escapedEmail}$`, $options: 'i' },
  }).limit(2);

  if (matches.length > 1) {
    const error = new Error('More than one member profile matches your account email. Please contact the church office.');
    error.code = 'MEMBER_PROFILE_AMBIGUOUS';
    error.statusCode = 409;
    throw error;
  }

  if (!matches.length) {
    const error = new Error('Your login is not linked to a member profile yet. Please contact the church office.');
    error.code = 'MEMBER_PROFILE_NOT_LINKED';
    error.statusCode = 404;
    throw error;
  }

  return matches[0];
}

function sendMemberAccessError(res, error) {
  if (error.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      error: error.message,
      code: error.code,
    });
  }

  console.error('Failed to resolve signed-in member:', error);
  return res.status(500).json({
    success: false,
    error: 'Could not load your member profile.',
    code: 'MEMBER_PROFILE_LOOKUP_FAILED',
  });
}

module.exports = {
  findMemberForUser,
  isSelfServiceRole,
  sendMemberAccessError,
};
