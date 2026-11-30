const { getTopic, topics } = require('./topics')

async function ensureRadarArchive(pool) {
  for (const { table } of Object.values(topics)) await pool.execute(`
    CREATE TABLE IF NOT EXISTS ${table} (
      week_start CHAR(10) CHARACTER SET ascii PRIMARY KEY,
      window_end CHAR(24) CHARACTER SET ascii NOT NULL,
      report JSON NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `)
}

function weekKey(windowEnd) {
  // Find the Monday of the report's week in UTC+8.
  const date = new Date(Date.parse(windowEnd) + 8 * 60 * 60 * 1000)
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  return date.toISOString().slice(0, 10)
}

async function saveReport(pool, report) {
  const { table } = getTopic(report.topic)
  const { candidates } = report
  if (!Array.isArray(candidates) || candidates.length > 10) throw new Error('雷達每期最多十條')
  if (candidates.some(candidate => !candidate.brief?.problem || !candidate.brief?.approach)) {
    throw new Error('候選情報須經編輯後才能歸檔')
  }
  const week = weekKey(report.windowEnd)
  const end = new Date(report.windowEnd).toISOString()
  const { githubObservations, ...published } = report
  const payload = JSON.stringify({ ...published, candidates })
  await pool.execute(`
    INSERT INTO ${table} (week_start, window_end, report)
    VALUES (?, ?, ?)
    ON DUPLICATE KEY UPDATE
      report = IF(? >= window_end, ?, report),
      window_end = GREATEST(?, window_end)
  `, [week, end, payload, end, payload, end])
}

module.exports = { ensureRadarArchive, saveReport, weekKey }
