require('dotenv').config()
const express = require('express')
const path = require('path')
const mongoose = require('mongoose')
const { google } = require('googleapis')
const { seal, emailConfigFor } = require('./integrations')
const User = require('./models/User')
const dbconnect = require('./config/db')
const Lead = require('./models/Lead')
const { run, decide, sendMail } = require('./agent')
const { router: auth, guard } = require('./auth')
const { ask, stats, today } = require('./chat')
if (!process.env.JWT_SECRET) throw new Error('.env me JWT_SECRET daalo')

dbconnect()
const app = express()
app.use(express.urlencoded({ extended: true }), express.json())
app.use(express.static(path.join(__dirname, 'client/dist')))

app.param('id', (req, res, next, id) => mongoose.isValidObjectId(id) ? next() : res.sendStatus(400))

app.use('/api/auth', auth)
app.use('/api', guard)

app.get('/api/stats', async (req, res) => res.json(await stats({ from: today(), to: today(), userId: req.userId })))

app.post('/api/chat', async (req, res) => res.json({ answer: await ask(req.body.history, req.userId) }))

app.get('/api/integrations', async (req, res) => {
  const user = await User.findById(req.userId).select('integrations')
  const emailConfig = await emailConfigFor(req.userId)
  res.json({ googleSheets: Boolean(user?.integrations?.googleSheets), mongoDb: Boolean(process.env.MONGO_URL), email: emailConfig?.email || '', hasEmail: Boolean(emailConfig) })
})
app.put('/api/email-settings', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase()
  const appPassword = String(req.body.appPassword || '').replace(/\s/g, '')
  if (!/^[^\s@]+@gmail\.com$/.test(email) || !/^[a-z\d]{16}$/i.test(appPassword)) {
    return res.status(400).json({ error: 'Enter a Gmail address and its 16-character Google app password.' })
  }
  await User.findByIdAndUpdate(req.userId, { $set: { emailConfig: seal({ email, appPassword }) } })
  res.json({ ok: true })
})
app.delete('/api/email-settings', async (req, res) => {
  await User.findByIdAndUpdate(req.userId, { $unset: { emailConfig: 1 } })
  res.sendStatus(204)
})
app.post('/api/integrations/google-sheets', async (req, res) => {
  try {
    const credentials = JSON.parse(req.body.serviceAccountJson || '')
    const spreadsheetId = String(req.body.spreadsheetId || '').trim()
    if (credentials.type !== 'service_account' || !credentials.client_email || !credentials.private_key || !/^[\w-]+$/.test(spreadsheetId)) throw new Error('Invalid credentials or spreadsheet ID')
    const auth = new google.auth.GoogleAuth({ credentials, scopes: ['https://www.googleapis.com/auth/spreadsheets'] })
    const sheets = google.sheets({ version: 'v4', auth })
    await sheets.spreadsheets.get({ spreadsheetId, fields: 'spreadsheetId' })
    await User.findByIdAndUpdate(req.userId, { $set: { 'integrations.googleSheets': seal({ credentials, spreadsheetId }) } })
    res.json({ ok: true })
  } catch {
    res.status(400).json({ error: 'Could not connect. Check the service account JSON, sheet ID, and sheet sharing permissions.' })
  }
})
app.delete('/api/integrations/google-sheets', async (req, res) => {
  await User.findByIdAndUpdate(req.userId, { $unset: { 'integrations.googleSheets': 1 } })
  res.sendStatus(204)
})

app.post('/api/leads', async (req, res) => {
  const { name, email, message } = req.body
  await Lead.create({ name, email, message, userId: req.userId })
  res.sendStatus(201)
})

app.post('/api/leads/:id/email', async (req, res) => {
  const lead = await Lead.findOne({ _id: req.params.id, userId: req.userId })
  if (!lead || !req.body.subject || !req.body.body) return res.sendStatus(400)
  await sendMail(lead, req.body.subject, req.body.body)
  res.sendStatus(204)
})

app.get('/api/leads', async (req, res) => res.json(await Lead.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(200).lean()))

app.post('/form/data', async (req, res) => {
  const { name, email, message } = req.body
  const lead = await Lead.create({ name, email, message, userId: req.userId })
  res.json({ status: 'received' })
  run(lead.id).catch(console.error) // background me AI
})

app.post('/api/leads/:id/run', async (req, res) => {
  if (!await Lead.exists({ _id: req.params.id, userId: req.userId })) return res.sendStatus(404)
  run(req.params.id).catch(console.error)
  res.sendStatus(202)
})

app.post('/api/leads/:id/decision', async (req, res) => {
  if (!await Lead.exists({ _id: req.params.id, userId: req.userId })) return res.sendStatus(404)
  decide(req.params.id, req.body.approve === true, req.body.feedback).catch(console.error)
  res.sendStatus(202)
})

app.patch('/api/leads/:id', async (req, res) => {
  const { status, value, followUpAt } = req.body
  const update = { status, value, followUpAt } // undefined fields ignore hote hain
  if (status) update.closedAt = ['Won', 'Lost'].includes(status) ? new Date() : null
  await Lead.findOneAndUpdate({ _id: req.params.id, userId: req.userId }, update, { runValidators: true })
  res.sendStatus(204)
})

module.exports = app
