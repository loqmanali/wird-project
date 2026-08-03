const { spawn } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const projectRoot = path.resolve(__dirname, '..')
const demoDirectory = path.join(os.tmpdir(), 'wird-desktop-insights-demo')
const supportedScenarios = new Set(['increase', 'decrease', 'time', 'sessions'])
const scenario = process.argv[2] || 'increase'

if (!supportedScenarios.has(scenario)) {
  console.error(`Unknown scenario: ${scenario}`)
  console.error('Use one of: increase, decrease, time, sessions')
  process.exit(1)
}

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function addDays(date, days) {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

function localIso(dateKey, time) {
  const [year, month, day] = dateKey.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  return new Date(year, month - 1, day, hour, minute).toISOString()
}

function insertSession(db, input) {
  const completedAt = input.status === 'completed' || input.status === 'ended_early'
    ? localIso(input.date, input.completedTime || input.actualTime || input.scheduledTime)
    : null
  db.prepare(`
    INSERT INTO reading_sessions (
      plan_id, scheduled_date, scheduled_time, session_order, duration_minutes,
      postponed_until, started_at, completed_at, active_seconds, status,
      start_surah, start_ayah, start_page, start_global_ayah,
      end_surah, end_ayah, end_page, end_global_ayah
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, 1, 1, 2, 1, 2)
  `).run(
    input.date,
    input.scheduledTime,
    input.order,
    input.duration,
    input.postponedUntil || null,
    input.actualTime ? localIso(input.date, input.actualTime) : null,
    completedAt,
    input.activeSeconds,
    input.status,
  )
}

async function prepareDemoDatabase() {
  fs.rmSync(demoDirectory, { recursive: true, force: true })
  fs.mkdirSync(demoDirectory, { recursive: true })
  const moduleUrl = pathToFileURL(path.join(projectRoot, 'electron', 'dist', 'database', 'user-database.js')).href
  const { UserDatabase } = await import(moduleUrl)
  const database = new UserDatabase(path.join(demoDirectory, 'user.db'))
  const db = database.database
  const now = new Date()
  const createdAt = addDays(now, -14).toISOString()
  const updatedAt = now.toISOString()
  const sessionsPerDay = scenario === 'time' || scenario === 'sessions' ? 2 : 1

  db.prepare(`
    INSERT INTO reading_plan (
      id, start_type, start_surah, start_ayah, start_page, sessions_per_day,
      repeat_mode, repeat_days, active, created_at, updated_at
    ) VALUES (1, 'quran', 1, 1, 1, ?, 'daily', '[0,1,2,3,4,5,6]', 1, ?, ?)
  `).run(sessionsPerDay, createdAt, updatedAt)
  db.prepare(`
    INSERT INTO reading_progress (
      plan_id, current_surah, current_ayah, current_page, current_global_ayah, updated_at
    ) VALUES (1, 1, 1, 1, 1, ?)
  `).run(updatedAt)

  if (scenario === 'increase') {
    db.prepare("INSERT INTO reading_times (plan_id,session_order,start_time,duration_minutes) VALUES (1,1,'20:00',15)").run()
    for (let offset = -9; offset <= 0; offset += 1) {
      insertSession(db, { date: localDateKey(addDays(now, offset)), scheduledTime: '20:00', actualTime: '20:00', completedTime: '20:21', order: 1, duration: 15, activeSeconds: 21 * 60, status: 'completed' })
    }
  } else if (scenario === 'decrease') {
    db.prepare("INSERT INTO reading_times (plan_id,session_order,start_time,duration_minutes) VALUES (1,1,'20:00',20)").run()
    for (let offset = -9; offset <= 0; offset += 1) {
      insertSession(db, { date: localDateKey(addDays(now, offset)), scheduledTime: '20:00', actualTime: '20:00', completedTime: '20:08', order: 1, duration: 20, activeSeconds: 8 * 60, status: offset < -3 ? 'completed' : 'ended_early' })
    }
  } else if (scenario === 'time') {
    db.prepare("INSERT INTO reading_times (plan_id,session_order,start_time,duration_minutes) VALUES (1,1,'07:00',15),(1,2,'20:00',15)").run()
    for (let offset = -9; offset <= 0; offset += 1) {
      const minute = 10 + ((offset + 9) % 3) * 5
      insertSession(db, { date: localDateKey(addDays(now, offset)), scheduledTime: '07:00', actualTime: `08:${String(minute).padStart(2, '0')}`, completedTime: '08:25', order: 1, duration: 15, activeSeconds: 10 * 60, status: offset < -6 ? 'completed' : 'ended_early' })
    }
    for (let offset = -4; offset <= 0; offset += 1) {
      insertSession(db, { date: localDateKey(addDays(now, offset)), scheduledTime: '20:00', actualTime: '20:00', completedTime: '20:15', order: 2, duration: 15, activeSeconds: 15 * 60, status: 'completed' })
    }
  } else {
    db.prepare("INSERT INTO reading_times (plan_id,session_order,start_time,duration_minutes) VALUES (1,1,'08:00',15),(1,2,'20:00',15)").run()
    for (let offset = -13; offset <= 0; offset += 1) {
      const date = localDateKey(addDays(now, offset))
      insertSession(db, { date, scheduledTime: '08:00', actualTime: offset === -13 ? null : '08:00', completedTime: '08:15', order: 1, duration: 15, activeSeconds: offset === -13 ? 0 : 15 * 60, status: offset === -13 ? 'skipped' : 'completed' })
      insertSession(db, { date, scheduledTime: '20:00', actualTime: null, order: 2, duration: 15, activeSeconds: 0, status: 'skipped' })
    }
  }

  database.close()
}

async function main() {
  await prepareDemoDatabase()
  console.log(`Wird insights demo is ready: ${scenario}`)
  console.log(`Isolated data: ${demoDirectory}`)
  console.log('Close it with Ctrl+C. Your real user.db is not used.')
  const child = spawn('npm run dev', [], {
    cwd: projectRoot,
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      WIRD_TEST_USER_DATA: demoDirectory,
      WIRD_ENABLE_TASK_SCHEDULER: '0',
      WIRD_INSIGHTS_DEMO: '1',
    },
  })
  child.on('error', (error) => {
    console.error(error)
    process.exitCode = 1
  })
  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal)
    else process.exitCode = code ?? 0
  })
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
