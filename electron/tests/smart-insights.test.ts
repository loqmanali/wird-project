import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { UserDatabase } from '../database/user-database'
import {
  buildSmartSummary,
  classifySessionPeriod,
  median,
  selectSuggestion,
  SmartInsightsService,
  type InsightPlan,
  type InsightSession,
} from '../services/smart-insights-service'

const DAY_MS = 86_400_000
const NOW = new Date(2026, 7, 3, 12, 0, 0)

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function day(offset: number): string {
  return dateKey(new Date(NOW.getTime() + offset * DAY_MS))
}

function session(overrides: Partial<InsightSession> = {}): InsightSession {
  return {
    id: 1,
    planId: 1,
    scheduledDate: day(0),
    scheduledTime: '19:00',
    sessionOrder: 1,
    durationMinutes: 20,
    postponedUntil: null,
    startedAt: null,
    completedAt: null,
    activeSeconds: 1_200,
    status: 'completed',
    ...overrides,
  }
}

function plan(times: InsightPlan['times'] = [{ sessionOrder: 1, startTime: '19:00', durationMinutes: 20 }]): InsightPlan {
  return { id: 1, sessionsPerDay: times.length, repeatMode: 'daily', repeatDays: [0, 1, 2, 3, 4, 5, 6], updatedAt: '2026-08-01T00:00:00.000Z', times }
}

function startedAt(date: string, time: string): string {
  const [year, month, dateNumber] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  return new Date(year, month - 1, dateNumber, hour, minute).toISOString()
}

test('summary uses median, completion rate, active time, postponement, and local period', () => {
  const rows = [
    session({ id: 1, activeSeconds: 600, startedAt: startedAt(day(0), '08:00') }),
    session({ id: 2, activeSeconds: 720, startedAt: startedAt(day(-1), '08:10') }),
    session({ id: 3, activeSeconds: 7_200, startedAt: startedAt(day(-2), '08:20') }),
    session({ id: 4, status: 'ended_early', activeSeconds: 300, postponedUntil: `${day(-3)}T20:00:00` }),
  ]
  const summary = buildSmartSummary(rows, true)
  assert.equal(median([600, 720, 7_200]), 720)
  assert.equal(summary.scheduledSessions, 4)
  assert.equal(summary.completedSessions, 3)
  assert.equal(summary.completionRate, .75)
  assert.equal(summary.totalActiveSeconds, 8_820)
  assert.equal(summary.medianCompletedSeconds, 720)
  assert.equal(summary.postponedSessions, 1)
  assert.equal(summary.endedEarlySessions, 1)
  assert.equal(summary.bestPeriod, 'morning')
  assert.equal(classifySessionPeriod(rows[0]), 'morning')
})

test('duration rules require enough samples and suggest bounded five-minute changes', () => {
  const shortPlan = plan()
  const decreaseRows = Array.from({ length: 9 }, (_, index) => session({
    id: index + 1,
    scheduledDate: day(-index),
    activeSeconds: 8 * 60,
    status: index < 5 ? 'completed' : 'ended_early',
  }))
  const decreased = selectSuggestion(decreaseRows, shortPlan, NOW)
  assert.equal(decreased?.type, 'decrease_duration')
  assert.deepEqual(decreased?.change, { type: 'decrease_duration', sessionOrder: 1, startTime: '19:00', currentDuration: 20, suggestedDuration: 10 })
  assert.equal(selectSuggestion(decreaseRows.slice(0, 4), shortPlan, NOW), null)

  const increasePlan = plan([{ sessionOrder: 1, startTime: '19:00', durationMinutes: 15 }])
  const increaseRows = Array.from({ length: 5 }, (_, index) => session({ id: index + 1, scheduledDate: day(-index), durationMinutes: 15, activeSeconds: 21 * 60 }))
  const increased = selectSuggestion(increaseRows, increasePlan, NOW)
  assert.equal(increased?.type, 'increase_duration')
  assert.equal(increased?.change.type === 'increase_duration' && increased.change.suggestedDuration, 20)
})

test('time rule requires a stable pattern and rejects conflicts', () => {
  const rows = Array.from({ length: 10 }, (_, index) => {
    const scheduledDate = day(-index)
    const minute = 5 + (index % 3) * 5
    return session({
      id: index + 1,
      scheduledDate,
      activeSeconds: 10 * 60,
      status: index < 3 ? 'completed' : 'ended_early',
      startedAt: startedAt(scheduledDate, `20:${String(minute).padStart(2, '0')}`),
    })
  })
  const changed = selectSuggestion(rows, plan(), NOW)
  assert.equal(changed?.type, 'change_session_time')
  assert.equal(changed?.change.type === 'change_session_time' && changed.change.suggestedTime, '20:15')

  const conflictPlan = plan([
    { sessionOrder: 1, startTime: '19:00', durationMinutes: 20 },
    { sessionOrder: 2, startTime: '20:15', durationMinutes: 20 },
  ])
  assert.notEqual(selectSuggestion(rows, conflictPlan, NOW)?.type, 'change_session_time')
})

test('daily session reduction needs fourteen days and returns only one candidate', () => {
  const twoSessionPlan = plan([
    { sessionOrder: 1, startTime: '08:00', durationMinutes: 15 },
    { sessionOrder: 2, startTime: '20:00', durationMinutes: 15 },
  ])
  const rows: InsightSession[] = []
  for (let offset = -13; offset <= 0; offset += 1) {
    rows.push(session({ id: rows.length + 1, scheduledDate: day(offset), scheduledTime: '08:00', sessionOrder: 1, durationMinutes: 15, activeSeconds: offset === -13 ? 0 : 900, status: offset === -13 ? 'skipped' : 'completed' }))
    rows.push(session({ id: rows.length + 1, scheduledDate: day(offset), scheduledTime: '20:00', sessionOrder: 2, durationMinutes: 15, activeSeconds: 0, status: 'skipped' }))
  }
  const suggestion = selectSuggestion(rows, twoSessionPlan, NOW)
  assert.equal(suggestion?.type, 'reduce_daily_sessions')
  assert.equal(suggestion?.change.type === 'reduce_daily_sessions' && suggestion.change.suggestedCount, 1)
})

function databaseFixture(futureDays = 0): { directory: string; database: UserDatabase } {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-insights-test-'))
  const database = new UserDatabase(path.join(directory, 'user.db'))
  const db = database.database
  db.prepare(`INSERT INTO reading_plan (id,start_type,start_surah,start_ayah,start_page,sessions_per_day,repeat_mode,repeat_days,active,created_at,updated_at) VALUES (1,'quran',1,1,1,1,'daily','[0,1,2,3,4,5,6]',1,?,?)`).run(plan().updatedAt, plan().updatedAt)
  db.prepare(`INSERT INTO reading_times (plan_id,session_order,start_time,duration_minutes) VALUES (1,1,'19:00',15)`).run()
  const insert = db.prepare(`INSERT INTO reading_sessions (plan_id,scheduled_date,scheduled_time,session_order,duration_minutes,started_at,completed_at,active_seconds,status) VALUES (1,?,'19:00',1,15,?,?,1260,'completed')`)
  for (let offset = -9; offset <= futureDays; offset += 1) {
    const date = day(offset)
    insert.run(date, startedAt(date, '19:00'), startedAt(date, '19:21'))
  }
  return { directory, database }
}

test('service lifecycle prevents duplicates and supports snooze, dismiss, disable, and plan expiry', () => {
  const fixture = databaseFixture(9)
  try {
    const service = new SmartInsightsService(() => fixture.database, () => undefined)
    const first = service.getSuggestion(NOW)
    assert.equal(first?.type, 'increase_duration')
    assert.equal(service.getSuggestion(NOW)?.id, first?.id)
    service.snoozeSuggestion(first?.id, NOW)
    assert.equal(service.getSuggestion(new Date(NOW.getTime() + 6 * DAY_MS)), null)
    const resumed = service.getSuggestion(new Date(NOW.getTime() + 8 * DAY_MS))
    assert.equal(resumed?.id, first?.id)
    service.dismissSuggestion(resumed?.id, new Date(NOW.getTime() + 8 * DAY_MS))
    assert.equal(service.getSuggestion(new Date(NOW.getTime() + 9 * DAY_MS)), null)

    fixture.database.database.prepare('UPDATE settings SET smart_suggestions_enabled=0 WHERE id=1').run()
    assert.ok(service.getSummary(NOW))
    assert.equal(service.getSuggestion(NOW), null)
    fixture.database.database.prepare('UPDATE settings SET smart_suggestions_enabled=1 WHERE id=1').run()
    fixture.database.database.prepare("UPDATE smart_suggestions SET status='pending', dismissed_at_utc=NULL WHERE id=?").run(first?.id)
    fixture.database.database.prepare("UPDATE reading_plan SET updated_at='2026-08-03T13:00:00.000Z' WHERE id=1").run()
    service.getSuggestion(NOW)
    const expired = fixture.database.database.prepare("SELECT COUNT(*) AS count FROM smart_suggestions WHERE status='expired'").get() as { count: number }
    assert.ok(Number(expired.count) >= 1)
  } finally {
    fixture.database.close()
    fs.rmSync(fixture.directory, { recursive: true, force: true })
  }
})

test('applying a suggestion is transactional, preserves history, updates future sessions, and reschedules once', async () => {
  const fixture = databaseFixture()
  let reschedules = 0
  try {
    const service = new SmartInsightsService(() => fixture.database, () => { reschedules += 1 })
    const suggestion = service.getSuggestion(NOW)
    assert.ok(suggestion)
    await assert.rejects(service.applySuggestion({ suggestionId: suggestion.id, durationMinutes: 40 }, NOW), /Invalid suggested duration/)
    assert.equal((fixture.database.database.prepare('SELECT duration_minutes AS duration FROM reading_times WHERE plan_id=1').get() as { duration: number }).duration, 15)
    assert.equal((fixture.database.database.prepare('SELECT status FROM smart_suggestions WHERE id=?').get(suggestion.id) as { status: string }).status, 'pending')

    const tomorrow = day(1)
    fixture.database.database.prepare(`INSERT INTO reading_sessions (plan_id,scheduled_date,scheduled_time,session_order,duration_minutes,active_seconds,status) VALUES (1,?,'19:00',1,15,0,'scheduled')`).run(tomorrow)
    const historical = fixture.database.database.prepare(`SELECT id,active_seconds FROM reading_sessions WHERE scheduled_date=?`).get(day(-1)) as { id: number; active_seconds: number }
    await service.applySuggestion({ suggestionId: suggestion.id, durationMinutes: 20 }, NOW)
    assert.equal(reschedules, 1)
    assert.equal((fixture.database.database.prepare('SELECT duration_minutes AS duration FROM reading_times WHERE plan_id=1').get() as { duration: number }).duration, 20)
    assert.deepEqual(fixture.database.database.prepare('SELECT id,active_seconds FROM reading_sessions WHERE id=?').get(historical.id), historical)
    assert.equal((fixture.database.database.prepare(`SELECT duration_minutes AS duration FROM reading_sessions WHERE scheduled_date=? AND status='scheduled'`).get(tomorrow) as { duration: number }).duration, 20)
    assert.equal((fixture.database.database.prepare('SELECT status FROM smart_suggestions WHERE id=?').get(suggestion.id) as { status: string }).status, 'applied')
    assert.equal(service.getSuggestion(new Date(NOW.getTime() + DAY_MS)), null)
  } finally {
    fixture.database.close()
    fs.rmSync(fixture.directory, { recursive: true, force: true })
  }
})

test('scheduler failure rolls back both the plan and suggestion status', async () => {
  const fixture = databaseFixture()
  try {
    const service = new SmartInsightsService(() => fixture.database, () => { throw new Error('scheduler failed') })
    const suggestion = service.getSuggestion(NOW)
    assert.ok(suggestion)
    await assert.rejects(service.applySuggestion({ suggestionId: suggestion.id }, NOW), /scheduler failed/)
    assert.equal((fixture.database.database.prepare('SELECT duration_minutes AS duration FROM reading_times WHERE plan_id=1').get() as { duration: number }).duration, 15)
    assert.equal((fixture.database.database.prepare('SELECT status FROM smart_suggestions WHERE id=?').get(suggestion.id) as { status: string }).status, 'pending')
  } finally {
    fixture.database.close()
    fs.rmSync(fixture.directory, { recursive: true, force: true })
  }
})
