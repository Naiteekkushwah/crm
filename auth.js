const crypto = require('crypto')
const router = require('express').Router()
const User = require('./models/User')

const sign = (v) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(v).digest('hex')
const hash = (pass, salt) => crypto.scryptSync(pass, salt, 32).toString('hex')

function login(res, id) {
  const data = `${id}.${Date.now() + 7 * 864e5}`
  res.cookie('token', `${data}.${sign(data)}`, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 864e5 })
  res.json({ ok: true })
}

function guard(req, res, next) {
  const [, id, exp, sig] = req.headers.cookie?.match(/(?:^|; )token=(\w+)\.(\d+)\.(\w+)/) ?? ''
  if (sig && sig === sign(`${id}.${exp}`) && exp > Date.now()) { req.userId = id; return next() }
  res.status(401).json({ error: 'Please sign in to continue.' })
}

router.post('/register', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase()
  const password = String(req.body.password || '')
  if (!email.includes('@') || password.length < 8) return res.status(400).json({ error: 'Enter a valid email and a password with at least 8 characters.' })
  // pehla account free, baaki sirf ALLOW_SIGNUP=true par
  if (process.env.ALLOW_SIGNUP !== 'true' && await User.exists({})) return res.status(403).json({ error: 'Account registration is currently closed.' })
  if (await User.exists({ email })) return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' })
  const salt = crypto.randomBytes(16).toString('hex')
  const user = await User.create({ email, password: `${salt}:${hash(password, salt)}` })
  login(res, user.id)
})

router.post('/login', async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email || '').trim().toLowerCase() })
  const [salt, saved] = user?.password.split(':') ?? []
  if (!user || hash(String(req.body.password || ''), salt) !== saved) return res.status(401).json({ error: 'The email or password is incorrect.' })
  login(res, user.id)
})

router.post('/logout', (req, res) => res.clearCookie('token').json({ ok: true }))

module.exports = { router, guard }
