import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { QuranDatabase } from '../database/quran-database'
import { UserDatabase } from '../database/user-database'
import { WirdService, type SessionPlanInput } from '../services/wird-service'

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-session-plan-'))
  const user = new UserDatabase(path.join(directory, 'user.db'))
  const quran = new QuranDatabase(path.resolve('resources', 'quran.db'))
  const service = new WirdService(quran, user)
  const now = new Date().toISOString()
  const db = user.database
  db.prepare(`INSERT INTO reading_plan (
    id,start_type,start_surah,start_ayah,start_page,sessions_per_day,
    repeat_mode,repeat_days,active,created_at,updated_at
  ) VALUES (1,'quran',1,1,1,1,'daily','[0,1,2,3,4,5,6]',1,?,?)`).run(now, now)
  const timeResult = db.prepare(`INSERT INTO reading_times (
    plan_id,session_order,name,start_time,duration_minutes,repeat_days,is_enabled
  ) VALUES (1,1,'جلسة الفجر','06:00',20,'[0,1,2,3,4,5,6]',1)`).run()
  const timeId = Number(timeResult.lastInsertRowid)
  db.prepare(`INSERT INTO reading_progress (
    plan_id,current_surah,current_ayah,current_page,current_global_ayah,updated_at
  ) VALUES (1,1,1,1,1,?)`).run(now)
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  db.prepare(`INSERT INTO reading_sessions (
    plan_id,reading_time_id,scheduled_date,scheduled_time,session_order,
    duration_minutes,active_seconds,status
  ) VALUES (1,?,?, '06:00',1,20,900,'completed')`).run(timeId, dateKey(yesterday))
  db.prepare(`INSERT INTO reading_sessions (
    plan_id,reading_time_id,scheduled_date,scheduled_time,session_order,
    duration_minutes,active_seconds,status
  ) VALUES (1,?,?, '06:00',1,20,0,'scheduled')`).run(timeId, dateKey(tomorrow))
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

function input(overrides: Partial<SessionPlanInput['sessions'][number]> = {}): SessionPlanInput {
  return {
    sessions: [{
      id: 1,
      name: 'جلسة الفجر',
      startTime: '06:00',
      durationMinutes: 20,
      repeatDays: [0, 1, 2, 3, 4, 5, 6],
      isEnabled: true,
      ...overrides,
    }],
  }
}

test('session plan migration stores names, repeat days, enabled state, and session linkage', () => {
  const current = fixture()
  try {
    const columns = new Set((current.user.database.prepare('PRAGMA table_info(reading_times)').all() as Array<{ name: string }>).map((column) => column.name))
    assert.ok(columns.has('name'))
    assert.ok(columns.has('repeat_days'))
    assert.ok(columns.has('is_enabled'))
    assert.ok(columns.has('disabled_at_utc'))
    const sessionColumns = new Set((current.user.database.prepare('PRAGMA table_info(reading_sessions)').all() as Array<{ name: string }>).map((column) => column.name))
    assert.ok(sessionColumns.has('reading_time_id'))
  } finally {
    current.close()
  }
})

test('editing the plan preserves history and progress and replaces future sessions only', async () => {
  const current = fixture()
  try {
    const db = current.user.database
    const historical = db.prepare("SELECT id,active_seconds AS activeSeconds FROM reading_sessions WHERE status='completed'").get()
    let reschedules = 0
    await current.service.applySessionPlan(input({ startTime: '07:30', durationMinutes: 30, repeatDays: [1, 3, 5] }), () => { reschedules += 1 })
    assert.equal(reschedules, 1)
    assert.deepEqual(db.prepare("SELECT id,active_seconds AS activeSeconds FROM reading_sessions WHERE status='completed'").get(), historical)
    assert.equal((db.prepare('SELECT current_global_ayah AS ayah FROM reading_progress WHERE plan_id=1').get() as { ayah: number }).ayah, 1)
    const definition = db.prepare('SELECT start_time AS time,duration_minutes AS duration,repeat_days AS days FROM reading_times WHERE plan_id=1').get() as { time: string; duration: number; days: string }
    assert.equal(definition.time, '07:30')
    assert.equal(definition.duration, 30)
    assert.equal(definition.days, '[1,3,5]')
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM reading_sessions WHERE status='scheduled' AND scheduled_time='06:00'").get() as { count: number }).count, 0)
  } finally {
    current.close()
  }
})

test('validation rejects overlaps, a sixth session, and removing the final session', async () => {
  const current = fixture()
  try {
    const overlap: SessionPlanInput = {
      sessions: [
        input().sessions[0],
        { name: 'جلسة ثانية', startTime: '06:10', durationMinutes: 20, repeatDays: [0, 1, 2, 3, 4, 5, 6], isEnabled: true },
      ],
    }
    await assert.rejects(current.service.applySessionPlan(overlap, () => undefined), /Session schedule conflict/)
    await assert.rejects(current.service.applySessionPlan({ sessions: [] }, () => undefined), /At least one session/)
    const six = Array.from({ length: 6 }, (_, index) => ({ name: `جلسة ${index + 1}`, startTime: `${String(index * 2).padStart(2, '0')}:00`, durationMinutes: 20, repeatDays: [1], isEnabled: true }))
    await assert.rejects(current.service.applySessionPlan({ sessions: six }, () => undefined), /limit exceeded/)
  } finally {
    current.close()
  }
})

test('a scheduler failure rolls back definitions, future sessions, and progress', async () => {
  const current = fixture()
  try {
    const db = current.user.database
    const beforeDefinition = db.prepare('SELECT start_time AS time,duration_minutes AS duration FROM reading_times WHERE plan_id=1').get()
    const beforeFuture = db.prepare("SELECT COUNT(*) AS count FROM reading_sessions WHERE status='scheduled'").get()
    await assert.rejects(
      current.service.applySessionPlan({ ...input({ startTime: '09:00', durationMinutes: 40 }), progressGlobalAyah: 10 }, () => { throw new Error('scheduler failed') }),
      /scheduler failed/,
    )
    assert.deepEqual(db.prepare('SELECT start_time AS time,duration_minutes AS duration FROM reading_times WHERE plan_id=1').get(), beforeDefinition)
    assert.deepEqual(db.prepare("SELECT COUNT(*) AS count FROM reading_sessions WHERE status='scheduled'").get(), beforeFuture)
    assert.equal((db.prepare('SELECT current_global_ayah AS ayah FROM reading_progress WHERE plan_id=1').get() as { ayah: number }).ayah, 1)
  } finally {
    current.close()
  }
})
