const crypto = require('crypto')
const { google } = require('googleapis')
const User = require('./models/User')

const key = () => crypto.createHash('sha256').update(process.env.JWT_SECRET).digest()
function seal(value) {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv)
  const data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
  return [iv, cipher.getAuthTag(), data].map(x => x.toString('base64')).join('.')
}
function open(value) {
  const [iv, tag, data] = value.split('.').map(x => Buffer.from(x, 'base64'))
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv)
  decipher.setAuthTag(tag)
  return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString())
}
async function sheetsFor(userId) {
  const user = await User.findById(userId).select('integrations')
  const saved = user?.integrations?.googleSheets
  if (!saved) return null
  const config = open(saved)
  const auth = new google.auth.GoogleAuth({ credentials: config.credentials, scopes: ['https://www.googleapis.com/auth/spreadsheets'] })
  return { sheets: google.sheets({ version: 'v4', auth }), spreadsheetId: config.spreadsheetId }
}
async function emailConfigFor(userId) {
  const user = await User.findById(userId).select('emailConfig')
  return user?.emailConfig ? open(user.emailConfig) : null
}
module.exports = { seal, sheetsFor, emailConfigFor }
