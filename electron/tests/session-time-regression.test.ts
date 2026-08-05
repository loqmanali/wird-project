import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { QuranDatabase } from '../database/quran-database'
import { UserDatabase } from '../database/user-database'
import {
  formatWindowsTaskSchedule,
  localSessionTimeToUtc,
  parseLocalDateTime,
  planClockTo24Hour,
  sessionEffectiveDate,
  utcToLocalSessionTime,
} from '../shared/session-time'
import { SESSION_NOTIFICATION_GRACE_MS, WirdService } from '../services/wird-service'
import { buildWindowsTaskCreateArguments, WIRD_TASK_NAME } from '../services/windows-task-scheduler'

function dateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-time-regression-'))
  const user = new UserDatabase(path.join(directory, 'user.db'))
  const quran = new QuranDatabase(path.resolve('resources', 'quran.db'))
  const service = new WirdService(quran, user)
  return {
    directory,
    user,
    quran,
    service,
    close() {
      quran.close()
      user.close()
      fs.rmSync(directory, { recursive: true, force: true })
    },
  }
}

function saveDaily(service: WirdService, startTime: string, durationMinutes = 20) {
  return service.savePlan({
    startType: 'quran',
    sessionsPerDay: 1,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [{ sessionOrder: 1, startTime, durationMinutes }],
  })
}

test('12-hour UI values convert to exact 24-hour plan values', () => {
  assert.equal(planClockTo24Hour(1, 0, 'am'), '01:00')
  assert.equal(planClockTo24Hour(10, 0, 'am'), '10:00')
  assert.equal(planClockTo24Hour(11, 59, 'am'), '11:59')
  assert.equal(planClockTo24Hour(12, 0, 'pm'), '12:00')
  assert.equal(planClockTo24Hour(1, 0, 'pm'), '13:00')
  assert.equal(planClockTo24Hour(10, 0, 'pm'), '22:00')
  assert.equal(planClockTo24Hour(11, 59, 'pm'), '23:59')
  assert.equal(planClockTo24Hour(12, 0, 'am'), '00:00')
  assert.equal(planClockTo24Hour(12, 30, 'am'), '00:30')
})

test('local to UTC to local is a lossless single conversion', () => {
  const date = '2026-08-06'
  for (const time of ['01:00', '10:00', '11:59', '12:00', '13:00', '22:00', '23:59', '00:00', '00:30']) {
    const utc = localSessionTimeToUtc(date, time)
    assert.deepEqual(utcToLocalSessionTime(utc), { date, time })
  }
})

test('UI to DB to UI preserves 10 AM, 10 PM, midnight, and noon after reopen', () => {
  for (const time of ['10:00', '22:00', '00:00', '12:00']) {
    const current = fixture()
    try {
      saveDaily(current.service, time)
      assert.equal((current.service.getPlan()?.times[0] as Record<string, unknown>).startTime, time)
      current.user.close()
      current.user.reopen()
      assert.equal((current.service.getPlan()?.times[0] as Record<string, unknown>).startTime, time)
    } finally {
      current.close()
    }
  }
})

test('late sessions stay due in the UI but never produce a many-hours-late notification', () => {
  const current = fixture()
  try {
    saveDaily(current.service, '10:00')
    current.service.ensureUpcomingSessions()
    const todayAtTen = parseLocalDateTime(dateKey(), '10:00').getTime()
    assert.ok(current.service.getReminderStatus(todayAtTen + 12 * 60 * 60_000).dueSession)
    assert.equal(current.service.getSessionNeedingNotification(todayAtTen + 12 * 60 * 60_000), null)
    assert.ok(current.service.getSessionNeedingNotification(todayAtTen + SESSION_NOTIFICATION_GRACE_MS))
    assert.equal(current.service.getSessionNeedingNotification(todayAtTen + SESSION_NOTIFICATION_GRACE_MS + 1), null)
  } finally {
    current.close()
  }
})

test('scheduler skips an overdue session and selects the next future occurrence', () => {
  const current = fixture()
  try {
    saveDaily(current.service, '10:00')
    current.service.ensureUpcomingSessions()
    const todayAtTen = parseLocalDateTime(dateKey(), '10:00').getTime()
    const next = current.service.getNextScheduledSession(todayAtTen + 12 * 60 * 60_000) as Record<string, unknown>
    assert.notEqual(String(next.scheduledDate), dateKey())
    assert.equal(next.scheduledTime, '10:00')
  } finally {
    current.close()
  }
})

test('postponement uses its UTC ISO instant once and displays the correct local time', () => {
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const postponedLocal = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate(), 22, 0, 0, 0)
  const effective = sessionEffectiveDate({
    scheduledDate: dateKey(tomorrow),
    scheduledTime: '10:00',
    postponedUntil: postponedLocal.toISOString(),
  })
  assert.equal(effective.getTime(), postponedLocal.getTime())
  assert.deepEqual(utcToLocalSessionTime(effective.toISOString()), {
    date: dateKey(tomorrow),
    time: '22:00',
  })
})

test('a session crossing midnight keeps its trigger day and computes the next-day end', () => {
  const start = parseLocalDateTime('2026-08-06', '23:50')
  const end = new Date(start.getTime() + 20 * 60_000)
  assert.deepEqual(formatWindowsTaskSchedule(start), { date: '08/06/2026', time: '23:50' })
  assert.equal(dateKey(end), '2026-08-07')
  assert.equal(`${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`, '00:10')
})

test('Windows task creation uses local time and force-replaces the single named task', () => {
  const local = parseLocalDateTime('2026-08-06', '10:00')
  const args = buildWindowsTaskCreateArguments(WIRD_TASK_NAME, '"Wird.exe" --open-session=42', local)
  assert.equal(args[args.indexOf('/TN') + 1], WIRD_TASK_NAME)
  assert.equal(args[args.indexOf('/SD') + 1], '08/06/2026')
  assert.equal(args[args.indexOf('/ST') + 1], '10:00')
  assert.equal(args.filter((value) => value === '/F').length, 1)
  assert.equal(args.filter((value) => value === '/Create').length, 1)
})

test('changing a future plan time preserves historical sessions', async () => {
  const current = fixture()
  try {
    const plan = saveDaily(current.service, '10:00')
    assert.ok(plan)
    const definition = current.service.getSessionPlan()?.sessions[0]
    assert.ok(definition)
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const historical = current.user.database.prepare(`INSERT INTO reading_sessions (
      plan_id,reading_time_id,scheduled_date,scheduled_time,session_order,duration_minutes,
      active_seconds,status
    ) VALUES (?,?,?,?,?,?,600,'completed')`).run(
      plan.id, definition.id, dateKey(yesterday), '10:00', 1, 20,
    )
    await current.service.applySessionPlan({ sessions: [{
      id: definition.id,
      name: definition.name,
      startTime: '22:00',
      durationMinutes: 20,
      repeatDays: [0, 1, 2, 3, 4, 5, 6],
      isEnabled: true,
    }] }, () => undefined)
    const row = current.user.database.prepare('SELECT scheduled_time AS time,active_seconds AS seconds,status FROM reading_sessions WHERE id=?').get(historical.lastInsertRowid) as { time: string; seconds: number; status: string }
    assert.deepEqual({ ...row }, { time: '10:00', seconds: 600, status: 'completed' })
    assert.equal((current.service.getPlan()?.times[0] as Record<string, unknown>).startTime, '22:00')
  } finally {
    current.close()
  }
})
