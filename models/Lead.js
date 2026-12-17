const mongoose = require('mongoose')
const STATUSES = ['New', 'In Progress', 'Done', 'Won', 'Lost']

const Lead = mongoose.model('Lead', new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  name: { type: String, required: true },
  email: { type: String, required: true },
  message: { type: String, required: true },
  status: { type: String, enum: STATUSES, default: 'New' },
  threadId: String,
  pending: mongoose.Schema.Types.Mixed, // approval ka wait kar rahe actions
  note: String,                         // AI ka last update
  inSheet: Boolean,
  emailedAt: Date,
  value: { type: Number, default: 0, min: 0 },
  followUpAt: Date,
  closedAt: Date,
}, { timestamps: true }))

module.exports = Object.assign(Lead, { STATUSES })
