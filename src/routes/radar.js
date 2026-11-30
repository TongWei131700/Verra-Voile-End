const express = require('express')
const { pool } = require('../db')
const { topics } = require('../radar/topics')

const router = express.Router()

router.use('/reports', (req, res, next) => {
  const topic = req.query.topic ?? 'agent'
  if (typeof topic !== 'string' || !Object.hasOwn(topics, topic)) return res.sendStatus(400)
  res.locals.table = topics[topic].table
  next()
})

router.get('/reports', async (_req, res) => {
  const [rows] = await pool.execute(`
    SELECT week_start AS week, window_end AS windowEnd,
      JSON_UNQUOTE(JSON_EXTRACT(report, '$.windowStart')) AS windowStart,
      JSON_LENGTH(report, '$.candidates') AS count
    FROM ${res.locals.table}
    ORDER BY week_start DESC
  `)
  res.json(rows)
})

router.get('/reports/:week', async (req, res) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.params.week)) return res.sendStatus(400)
  const [rows] = await pool.execute(`SELECT report FROM ${res.locals.table} WHERE week_start = ?`, [req.params.week])
  if (!rows.length) return res.sendStatus(404)
  const { report } = rows[0]
  res.json(typeof report === 'string' ? JSON.parse(report) : report)
})

router.use((error, _req, res, _next) => {
  console.error('[Radar] 讀取歸檔失敗:', error.code || error.name)
  res.status(503).json({ message: '暫時無法讀取雷達歸檔' })
})

module.exports = router
