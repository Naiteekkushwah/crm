const mongoose = require('mongoose')
module.exports = mongoose.model('User', new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  integrations: { type: mongoose.Schema.Types.Mixed, default: {} },
  emailConfig: String,
}, { timestamps: true }))
