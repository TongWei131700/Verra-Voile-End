require('dotenv').config()

const http = require('http')
const express = require('express')
const cors = require('cors')
const path = require('path')
const { initDB, pool } = require('./db')
const { initChat } = require('./chat')
const { initAgentSocket } = require('./agent-socket')
const reservationRouter = require('./routes/reservation')
const uploadRouter = require('./routes/upload')
const authRouter = require('./routes/auth')
const adminRouter = require('./routes/admin')
const cartRouter = require('./routes/cart')
const wishlistRouter = require('./routes/wishlist')
const chatNotifyRouter = require('./routes/chat')
const productsRouter = require('./routes/products')
const versionRouter = require('./routes/version')
const crawlRouter = require('./routes/crawl')
const dataVersionRouter = require('./routes/dataVersion')
const imageProxyRouter = require('./routes/imageProxy')
const agentRouter = require('./routes/agent')
const agentVideoRouter = require('./routes/agentVideo')
const radarRouter = require('./routes/radar')
const analyticsRouter = require('./routes/analytics')

const app = express()
const PORT = process.env.PORT || 3000

// 中间件
app.use(cors())
app.use(express.json())

// 静态文件托管（上传图片）—— 浏览器缓存 30 天，避免返回列表页时重复请求
app.use('/uploads', express.static(path.join(__dirname, '../uploads'), { maxAge: '30d' }))

// 路由
app.use('/api/reservation', reservationRouter)
app.use('/api/upload', uploadRouter)
app.use('/api/auth', authRouter)
app.use('/api/admin', adminRouter)
app.use('/api/cart', cartRouter)
app.use('/api/wishlist', wishlistRouter)
app.use('/api/chat', chatNotifyRouter)
app.use('/api/products', productsRouter)
app.use('/api/version', versionRouter)
app.use('/api/crawl', crawlRouter)
app.use('/api/data-version', dataVersionRouter)
app.use('/api/image-proxy', imageProxyRouter)
app.use('/api/agent', agentRouter)
app.use('/api/agent', agentVideoRouter)
app.use('/api/radar', radarRouter)
app.use('/api/analytics', analyticsRouter)

// 健康检查
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

let readinessQuery
app.get('/ready', async (req, res) => {
  // Share one check while the connection pool is busy.
  readinessQuery ??= pool.query({ sql: 'SELECT 1', timeout: 2000 })
    .then(() => true, () => false)
    .finally(() => { readinessQuery = undefined })
  let timer
  const ready = await Promise.race([
    readinessQuery,
    new Promise(resolve => { timer = setTimeout(() => resolve(false), 2500) }),
  ])
  clearTimeout(timer)
  res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'unavailable' })
})

// 启动服务
async function start() {
  try {
    await initDB()
    const server = http.createServer(app)
    const io = initChat(server)
    initAgentSocket(io)
    server.listen(PORT, () => {
      console.log(`✓ 服务已启动: http://localhost:${PORT}`)
      console.log(`  - POST /api/reservation  提交预约`)
      console.log(`  - GET  /api/reservation  查看预约列表`)
      console.log(`  - POST /api/upload        图片上传`)
      console.log(`  - POST /api/auth/register 用户注册`)
      console.log(`  - POST /api/auth/login    用户登录`)
      console.log(`  - POST /api/auth/send-code    发送验证码`)
      console.log(`  - POST /api/auth/login-by-code 验证码登录`)
      console.log(`  - WebSocket              实时聊天`)
      console.log(`  - GET  /api/cart          获取购物车`)
      console.log(`  - POST /api/cart/sync     同步购物车`)
      console.log(`  - GET  /health           健康检查`)
      console.log(`  - POST /api/crawl/start    触发爬取任务`)
      console.log(`  - GET  /api/crawl/state    查看爬取状态`)
      console.log(`  - GET  /api/image-proxy    图片代理`)
      console.log(`  - POST /api/agent/chat      AI 婚礼策划助手`)
      console.log(`  - POST /api/agent/upload-media  视频/图片上传分析`)
    })
  } catch (error) {
    console.error('启动失败:', error.message)
    process.exit(1)
  }
}

start()
