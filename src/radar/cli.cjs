const { readFile } = require('node:fs/promises')
const { parseArgs } = require('node:util')
const { getTopic } = require('./topics')
const { ingestRadar } = require('./ingest')

async function main() {
  const { values } = parseArgs({ options: { baseline: { type: 'string' }, save: { type: 'boolean' }, topic: { type: 'string', default: 'agent' }, raw: { type: 'boolean' } } })
  getTopic(values.topic)
  if (values.raw && values.save) throw new Error('--raw 不可與 --save 一起使用')
  require('dotenv').config({ quiet: true })
  const baseline = values.baseline ? JSON.parse(await readFile(values.baseline, 'utf8')) : undefined
  if (baseline && (baseline.topic ?? 'agent') !== values.topic) throw new Error('快照主題不符')
  const raw = await ingestRadar({ baseline, topic: values.topic })
  if (!raw.successfulQueries) {
    process.stdout.write(JSON.stringify(raw, null, 2) + '\n')
    process.exitCode = 1
    return
  }
  const report = values.raw ? raw : await (await import('./curator.mjs')).curateRadar(raw)
  if (values.save) {
    const { pool } = require('../db')
    const { ensureRadarArchive, saveReport } = require('./archive')
    try {
      await ensureRadarArchive(pool)
      await saveReport(pool, report)
    } finally {
      await pool.end()
    }
  }
  process.stdout.write(JSON.stringify(report, null, 2) + '\n')
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
