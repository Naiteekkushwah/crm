const app = require('./index')
const PORT = process.env.PORT || 3000
const HOST = process.env.HOST || '127.0.0.1'
app.listen(PORT, HOST, () => console.log(`server is running on port ${PORT}`))
