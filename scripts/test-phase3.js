import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { QuranDatabase } = require('../electron/dist/database/quran-database.js')
const { UserDatabase } = require('../electron/dist/database/user-database.js')
const { WirdService } = require('../electron/dist/services/wird-service.js')
const { WIRD_TASK_NAME } = require('../electron/dist/services/windows-task-scheduler.js')

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function timeKey(date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-phase3-'))
let quran
let user

try {
  quran = new QuranDatabase(path.join(projectRoot, 'resources', 'quran.db'))
  user = new UserDatabase(path.join(temporaryDirectory, 'user.db'))
  const service = new WirdService(quran, user)
  const now = new Date()

  service.savePlan({
    startType: 'quran',
    sessionsPerDay: 2,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [
      { sessionOrder: 1, startTime: timeKey(now), durationMinutes: 10 },
      {
        sessionOrder: 2,
        startTime: timeKey(new Date(now.getTime() + 60 * 60_000)),
        durationMinutes: 30,
      },
    ],
  })

  const firstRead = service.getTodaySessions()
  const secondRead = service.getTodaySessions()
  assert(firstRead.length === 2 && secondRead.length === 2, 'Duplicate daily sessions found')

  const due = service.getSessionNeedingNotification()
  assert(due, 'Due notification session was not detected')
  service.markNotificationShown(due.id)
  assert(service.getSessionNeedingNotification() === null, 'Duplicate notification was not blocked')

  const postponedTen = new Date(Date.now() + 10 * 60_000)
  service.postponeSession(due.id, postponedTen.toISOString())
  assert(
    service.getSession(due.id).postponedUntil === postponedTen.toISOString(),
    'Ten-minute postponement failed',
  )
  const postponedCustom = new Date(Date.now() + 47 * 60_000)
  service.postponeSession(due.id, postponedCustom.toISOString())
  assert(
    service.getSession(due.id).postponedUntil === postponedCustom.toISOString(),
    'Custom postponement failed',
  )
  assert(
    service.getSession(due.id).notificationShownAt === null,
    'Postponement did not reset notification state',
  )

  service.savePlan({
    startType: 'quran',
    sessionsPerDay: 1,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [{ sessionOrder: 1, startTime: '23:50', durationMinutes: 20 }],
  })
  assert(service.getTodaySessions().length === 1, 'Plan update did not rebuild scheduled sessions')

  const session = service.getTodaySessions()[0]
  user.database
    .prepare(
      `UPDATE reading_sessions
       SET scheduled_date = date('now', '-1 day')
       WHERE id = ?`,
    )
    .run(session.id)
  service.ensureUpcomingSessions()
  assert(service.getSession(session.id).status === 'skipped', 'Missed session was not skipped')

  const columns = user.database
    .prepare('PRAGMA table_info(reading_sessions)')
    .all()
    .map((column) => column.name)
  for (const name of [
    'session_order',
    'postponed_until',
    'notification_shown_at',
    'active_started_at',
    'paused_at',
    'active_seconds',
  ]) {
    assert(columns.includes(name), `Missing reading_sessions column: ${name}`)
  }
  const sessionsSql = user.database
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'reading_sessions'")
    .get().sql
  assert(
    sessionsSql.includes("'paused'") && sessionsSql.includes("'ended_early'"),
    'Session status migration is missing paused or ended_early',
  )

  service.updateSettings({
    startupEnabled: true,
    notificationsEnabled: false,
    closeBehavior: 'quit',
  })
  const settings = service.getSettings()
  assert(settings.startupEnabled && !settings.notificationsEnabled, 'Desktop settings failed')
  assert(settings.closeBehavior === 'quit', 'Close behavior setting failed')

  service.resetPlan()
  assert(service.getReminderStatus().nextSession === null, 'Reset retained a scheduled session')
  assert(WIRD_TASK_NAME === 'Wird Next Reading Session', 'Windows task name changed')

  console.log('Phase 3 integration tests passed')
  console.log('')
  console.log('Daily session deduplication: passed')
  console.log('Due-session detection: passed')
  console.log('Duplicate notification prevention: passed')
  console.log('10-minute and custom postponement: passed')
  console.log('Plan schedule update: passed')
  console.log('Missed session to skipped: passed')
  console.log('Database migration columns: passed')
  console.log('Desktop reminder settings: passed')
  console.log('Reset cleanup: passed')
  console.log(`Windows task name: ${WIRD_TASK_NAME}`)
} finally {
  user?.close()
  quran?.close()
  const resolvedTemp = path.resolve(temporaryDirectory)
  if (resolvedTemp.startsWith(path.resolve(os.tmpdir()) + path.sep)) {
    fs.rmSync(resolvedTemp, { recursive: true, force: true })
  }
}
