require('dotenv').config({ quiet: true })
const nodemailer = require('nodemailer')
const { pool } = require('../db')
const { topics } = require('./topics')
const { ingestRadar } = require('./ingest')
const { ensureRadarArchive, saveReport, weekKey } = require('./archive')

function smtp() {
  const { SMTP_USER: user, SMTP_PASS: pass } = process.env
  if (!user || !pass) throw new Error('請配置 SMTP_USER 和 SMTP_PASS')
  const host = process.env.SMTP_HOST || 'smtp.163.com'
  const port = Number(process.env.SMTP_PORT || 465)
  return nodemailer.createTransport({
    host, port, secure: port === 465, requireTLS: port !== 465,
    auth: { user, pass }, connectionTimeout: 12_000, socketTimeout: 25_000,
  })
}

async function main() {
  if (process.argv[2] === '--verify-smtp') {
    await smtp().verify()
    console.log('SMTP 連線與驗證成功')
    return
  }
  const to = process.argv[2]
  if (process.argv.length !== 3 || !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(to ?? '')) {
    throw new Error('請提供單一收件地址')
  }

  const now = new Date()
  const week = weekKey(now.toISOString())
  const { curateRadar } = await import('./curator.mjs')
  const transport = smtp()
  await ensureRadarArchive(pool)
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS radar_email_delivery (
      week_start CHAR(10) NOT NULL,
      recipient VARCHAR(254) NOT NULL,
      status VARCHAR(16) NOT NULL,
      PRIMARY KEY (week_start, recipient)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `)

  const [claim] = await pool.execute(
    "INSERT IGNORE INTO radar_email_delivery (week_start, recipient, status) VALUES (?, ?, 'pending')", [week, to],
  )
  if (!claim.affectedRows) {
    const [[receipt]] = await pool.execute('SELECT status FROM radar_email_delivery WHERE week_start = ? AND recipient = ?', [week, to])
    if (receipt.status !== 'sent') throw new Error('本週已有推送嘗試，請確認郵件狀態後再重試')
    console.log('本週已發送')
    return
  }
  const sections = []
  let failed = 0
  for (const [topic, { name }] of Object.entries(topics)) {
    try {
      const raw = await ingestRadar({ topic, now })
      if (!raw.successfulQueries) throw new Error('來源抓取全部失敗')
      const report = await curateRadar(raw)
      await saveReport(pool, report)
      const items = report.candidates.map((item, i) =>
        [`${i + 1}. ${item.title}`, '解決的問題｜' + item.brief.problem, '本次改動｜' + item.brief.approach, item.url].join('\n'))
      sections.push([name, ...(items.length ? items : ['本週無重大更新。']),
        ...(raw.errors.length ? ['部分來源暫時無法讀取。'] : [])].join('\n'))
    } catch {
      failed++
      sections.push(name + '\n本週生成或歸檔失敗。')
    }
  }

  const date = now.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })
  const page = process.env.RADAR_PUBLIC_URL
  const text = [...sections, ...(page ? ['線上週報\n' + page] : [])].join('\n\n')
  const sent = await transport.sendMail({
    from: process.env.SMTP_USER, to, subject: '每週技術雷達 · ' + date, text,
    messageId: '<weekly-radar-' + week + '.' + require('node:crypto').createHash('sha256').update(to).digest('hex').slice(0, 12)
      + '@' + process.env.SMTP_USER.split('@').at(-1) + '>',
  })
  if (!sent.accepted.length) throw new Error('SMTP 未接受郵件')
  await pool.execute("UPDATE radar_email_delivery SET status = 'sent' WHERE week_start = ? AND recipient = ?", [week, to])
  console.log('本週摘要已交給 SMTP，失敗主題數：' + failed)
  if (failed) process.exitCode = 1
}

main().catch(error => {
  console.error(error.code || error.message)
  process.exitCode = 1
}).finally(() => pool.end())
