const mongoose = require('mongoose');

const publicAnnouncementSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  body: {
    type: String,
    required: true,
    trim: true,
    maxlength: 5000,
  },
  publishedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  publishedAt: {
    type: Date,
    default: Date.now,
  },
}, {
  timestamps: true,
});

publicAnnouncementSchema.index({ publishedAt: -1 });

module.exports = mongoose.model('PublicAnnouncement', publicAnnouncementSchema);
