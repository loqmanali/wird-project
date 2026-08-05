import { QuranDatabase, type QuranAyah } from '../database/quran-database'
import { UserDatabase } from '../database/user-database'
import { sessionEffectiveDate } from '../shared/session-time'

export const SESSION_NOTIFICATION_GRACE_MS = 5 * 60_000

export type ReadingTimeInput = {
  sessionOrder: number
  startTime: string
  durationMinutes: number
}

export type SessionPlanItemInput = {
  id?: number
  name: string
  startTime: string
  durationMinutes: number
  repeatDays: number[]
  isEnabled: boolean
}

export type SessionPlanInput = {
  sessions: SessionPlanItemInput[]
  progressGlobalAyah?: number
}

export type PlanInput = {
  startType: 'quran' | 'page' | 'ayah'
  startSurah?: number
  startAyah?: number
  startPage?: number
  sessionsPerDay: number
  repeatMode: 'daily' | 'custom'
  repeatDays: number[]
  times: ReadingTimeInput[]
}

export type SettingsInput = Partial<{
  theme: 'light' | 'dark'
  quranFontSize: number
  mushafZoom: number
  readerPageMode: 'auto' | 'single' | 'spread'
  readerFitMode: 'height' | 'width' | 'custom'
  showAyahNumbers: boolean
  lastOpenedPage: number
  startupEnabled: boolean
  notificationsEnabled: boolean
  preSessionWidgetEnabled: boolean
  spiritualAudioEnabled: boolean
  spiritualMessagesEnabled: boolean
  smartSuggestionsEnabled: boolean
  selectedTafsirId: 'saadi' | 'muyassar' | 'ibn-kathir' | 'tabari' | 'qurtubi'
  spiritualContentMode: 'all' | 'verse_dua' | 'hadith' | 'encouragement'
  closeBehavior: 'tray' | 'quit'
}>

function isoNow(): string {
  return new Date().toISOString()
}

function dateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

function assertInteger(value: unknown, min: number, max: number, label: string): number {
  if (!Number.isInteger(value) || Number(value) < min || Number(value) > max) {
    throw new Error(`Invalid ${label}`)
  }
  return Number(value)
}

function assertTime(value: unknown): string {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new Error('Invalid session time')
  }
  return value
}

function assertSessionName(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Invalid session name')
  const name = value.trim()
  if (name.length < 1 || name.length > 60) throw new Error('Invalid session name')
  return name
}

function timeMinutes(value: string): number {
  const [hour, minute] = value.split(':').map(Number)
  return hour * 60 + minute
}

function sessionsConflict(sessions: SessionPlanItemInput[]): boolean {
  const intervals = sessions
    .filter((session) => session.isEnabled)
    .flatMap((session, sessionIndex) =>
      session.repeatDays.map((day) => {
        const start = day * 1_440 + timeMinutes(session.startTime)
        return { sessionIndex, start, end: start + session.durationMinutes }
      }),
    )
  const week = 7 * 1_440
  const expanded = intervals.flatMap((interval) => [
    interval,
    { ...interval, start: interval.start - week, end: interval.end - week },
    { ...interval, start: interval.start + week, end: interval.end + week },
  ])
  return intervals.some((first) =>
    expanded.some(
      (second) =>
        first.sessionIndex !== second.sessionIndex &&
        first.start < second.end &&
        second.start < first.end,
    ),
  )
}

export class WirdService {
  constructor(
    private readonly quran: QuranDatabase,
    private readonly userDatabase: UserDatabase,
  ) {}

  private get userDb() {
    return this.userDatabase.database
  }

  getSurahs() {
    return this.quran.getSurahs()
  }

  getPage(page: unknown) {
    return this.quran.getPage(assertInteger(page, 1, 604, 'page'))
  }

  getPages(pagesValue: unknown) {
    if (!Array.isArray(pagesValue) || pagesValue.length < 1 || pagesValue.length > 2) {
      throw new Error('One or two pages are required')
    }
    const pages = [...new Set(pagesValue.map((page) => assertInteger(page, 1, 604, 'page')))]
    return pages.map((page) => ({ page, ayahs: this.quran.getPage(page) }))
  }

  getAyah(surah: unknown, ayah: unknown) {
    const surahNumber = assertInteger(surah, 1, 114, 'surah')
    const ayahNumber = assertInteger(ayah, 1, 286, 'ayah')
    return this.quran.getAyah(surahNumber, ayahNumber)
  }

  getNextAyah(globalNumber: unknown) {
    return this.quran.getNextAyah(assertInteger(globalNumber, 1, 6236, 'global ayah'))
  }

  private validatePlan(input: PlanInput): { input: PlanInput; start: QuranAyah } {
    if (!input || !['quran', 'page', 'ayah'].includes(input.startType)) {
      throw new Error('Invalid start type')
    }
    const sessionsPerDay = assertInteger(input.sessionsPerDay, 1, 5, 'sessions per day')
    if (!['daily', 'custom'].includes(input.repeatMode)) throw new Error('Invalid repeat mode')
    if (!Array.isArray(input.repeatDays)) throw new Error('Invalid repeat days')
    const repeatDays = [...new Set(input.repeatDays.map((day) => assertInteger(day, 0, 6, 'day')))]
    if (input.repeatMode === 'custom' && repeatDays.length === 0) {
      throw new Error('At least one repeat day is required')
    }
    if (!Array.isArray(input.times) || input.times.length !== sessionsPerDay) {
      throw new Error('Each session requires a time and duration')
    }
    const times = input.times.map((time, index) => ({
      sessionOrder: assertInteger(time.sessionOrder, 1, sessionsPerDay, 'session order'),
      startTime: assertTime(time.startTime),
      durationMinutes: assertInteger(time.durationMinutes, 1, 360, 'duration'),
      expectedOrder: index + 1,
    }))
    if (new Set(times.map((time) => time.sessionOrder)).size !== sessionsPerDay) {
      throw new Error('Session order must be unique')
    }

    let start: QuranAyah | null = null
    if (input.startType === 'quran') start = this.quran.getAyah(1, 1)
    if (input.startType === 'page') {
      start = this.quran.getFirstAyahForPage(assertInteger(input.startPage, 1, 604, 'start page'))
    }
    if (input.startType === 'ayah') {
      start = this.quran.getAyah(
        assertInteger(input.startSurah, 1, 114, 'start surah'),
        assertInteger(input.startAyah, 1, 286, 'start ayah'),
      )
    }
    if (!start) throw new Error('Starting ayah was not found')

    return {
      input: {
        ...input,
        sessionsPerDay,
        repeatDays,
        times: times.map(({ expectedOrder: _expectedOrder, ...time }) => time),
      },
      start,
    }
  }

  savePlan(rawInput: PlanInput) {
    const { input, start } = this.validatePlan(rawInput)
    const existing = this.userDb
      .prepare('SELECT * FROM reading_plan WHERE active = 1 ORDER BY id DESC LIMIT 1')
      .get() as Record<string, unknown> | undefined
    const now = isoNow()

    this.userDb.exec('BEGIN IMMEDIATE')
    try {
      let planId: number
      if (existing) {
        planId = Number(existing.id)
        this.userDb
          .prepare(
            `UPDATE reading_plan SET
              start_type = ?, start_surah = ?, start_ayah = ?, start_page = ?,
              sessions_per_day = ?, repeat_mode = ?, repeat_days = ?, updated_at = ?
             WHERE id = ?`,
          )
          .run(
            input.startType,
            start.surahNumber,
            start.ayahNumber,
            start.page,
            input.sessionsPerDay,
            input.repeatMode,
            JSON.stringify(input.repeatDays),
            now,
            planId,
          )
        this.userDb.prepare('DELETE FROM reading_times WHERE plan_id = ?').run(planId)

        const startChanged =
          Number(existing.start_surah) !== start.surahNumber ||
          Number(existing.start_ayah) !== start.ayahNumber
        if (startChanged) {
          this.userDb.prepare('DELETE FROM reading_sessions WHERE plan_id = ?').run(planId)
          this.userDb
            .prepare(
              `UPDATE reading_progress SET
                current_surah = ?, current_ayah = ?, current_page = ?,
                current_global_ayah = ?, updated_at = ? WHERE plan_id = ?`,
            )
            .run(
              start.surahNumber,
              start.ayahNumber,
              start.page,
              start.globalNumber,
              now,
              planId,
            )
        } else {
          this.userDb
            .prepare(
              `DELETE FROM reading_sessions
               WHERE plan_id = ? AND status IN ('scheduled', 'skipped')`,
            )
            .run(planId)
        }
      } else {
        const result = this.userDb
          .prepare(
            `INSERT INTO reading_plan (
              start_type, start_surah, start_ayah, start_page, sessions_per_day,
              repeat_mode, repeat_days, active, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          )
          .run(
            input.startType,
            start.surahNumber,
            start.ayahNumber,
            start.page,
            input.sessionsPerDay,
            input.repeatMode,
            JSON.stringify(input.repeatDays),
            now,
            now,
          )
        planId = Number(result.lastInsertRowid)
        this.userDb
          .prepare(
            `INSERT INTO reading_progress (
              plan_id, current_surah, current_ayah, current_page,
              current_global_ayah, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .run(planId, start.surahNumber, start.ayahNumber, start.page, start.globalNumber, now)
      }

      const insertTime = this.userDb.prepare(
        `INSERT INTO reading_times (
          plan_id, session_order, start_time, duration_minutes
        ) VALUES (?, ?, ?, ?)`,
      )
      for (const time of input.times) {
        insertTime.run(planId, time.sessionOrder, time.startTime, time.durationMinutes)
      }
      this.userDb.exec('COMMIT')
      return this.getPlan()
    } catch (error) {
      this.userDb.exec('ROLLBACK')
      throw error
    }
  }

  getPlan() {
    const plan = this.userDb
      .prepare('SELECT * FROM reading_plan WHERE active = 1 ORDER BY id DESC LIMIT 1')
      .get() as Record<string, unknown> | undefined
    if (!plan) return null
    const times = this.userDb
      .prepare(
        `SELECT id, session_order AS sessionOrder, name,
                start_time AS startTime, duration_minutes AS durationMinutes,
                repeat_days AS repeatDays, is_enabled AS isEnabled,
                disabled_at_utc AS disabledAtUtc
         FROM reading_times WHERE plan_id = ? ORDER BY session_order`,
      )
      .all(Number(plan.id))
    const progress = this.userDb
      .prepare(
        `SELECT current_surah AS currentSurah, current_ayah AS currentAyah,
                current_page AS currentPage, current_global_ayah AS currentGlobalAyah,
                updated_at AS updatedAt
         FROM reading_progress WHERE plan_id = ?`,
      )
      .get(Number(plan.id))
    return {
      id: Number(plan.id),
      startType: plan.start_type,
      startSurah: Number(plan.start_surah),
      startAyah: Number(plan.start_ayah),
      startPage: Number(plan.start_page),
      sessionsPerDay: Number(plan.sessions_per_day),
      repeatMode: plan.repeat_mode,
      repeatDays: JSON.parse(String(plan.repeat_days)) as number[],
      createdAt: plan.created_at,
      updatedAt: plan.updated_at,
      times: (times as Array<Record<string, unknown>>).map((time) => ({
        ...time,
        name: String(time.name ?? `جلسة الورد ${time.sessionOrder}`),
        repeatDays: time.repeatDays
          ? JSON.parse(String(time.repeatDays)) as number[]
          : JSON.parse(String(plan.repeat_days)) as number[],
        isEnabled: Boolean(time.isEnabled),
      })),
      progress,
    }
  }

  getSessionPlan() {
    const plan = this.getPlan()
    if (!plan) return null
    const sessions = (plan.times as Array<Record<string, unknown>>).map((time) => ({
      id: Number(time.id),
      sessionOrder: Number(time.sessionOrder),
      name: String(time.name),
      startTime: String(time.startTime),
      durationMinutes: Number(time.durationMinutes),
      repeatDays: time.repeatDays as number[],
      isEnabled: Boolean(time.isEnabled),
      disabledAtUtc: time.disabledAtUtc ? String(time.disabledAtUtc) : null,
      nextOccurrence: Boolean(time.isEnabled)
        ? this.nextSessionPlanOccurrence(String(time.startTime), time.repeatDays as number[])
        : null,
    }))
    return { planId: plan.id, progress: plan.progress, sessions }
  }

  private nextSessionPlanOccurrence(startTime: string, repeatDays: number[]): string | null {
    const [hour, minute] = startTime.split(':').map(Number)
    const now = new Date()
    for (let offset = 0; offset <= 8; offset += 1) {
      const candidate = new Date(now)
      candidate.setDate(now.getDate() + offset)
      candidate.setHours(hour, minute, 0, 0)
      if (repeatDays.includes(candidate.getDay()) && candidate.getTime() > now.getTime()) {
        return candidate.toISOString()
      }
    }
    return null
  }

  private validateSessionPlan(rawInput: SessionPlanInput): SessionPlanInput {
    if (!rawInput || !Array.isArray(rawInput.sessions)) throw new Error('Invalid session plan')
    if (rawInput.sessions.length < 1) throw new Error('At least one session is required')
    if (rawInput.sessions.length > 5) throw new Error('Session plan limit exceeded')
    const ids = new Set<number>()
    const sessions = rawInput.sessions.map((session) => {
      const id = session.id === undefined
        ? undefined
        : assertInteger(session.id, 1, Number.MAX_SAFE_INTEGER, 'session plan id')
      if (id !== undefined) {
        if (ids.has(id)) throw new Error('Duplicate session plan id')
        ids.add(id)
      }
      if (!Array.isArray(session.repeatDays)) throw new Error('Invalid repeat days')
      const repeatDays = [...new Set(session.repeatDays.map((day) => assertInteger(day, 0, 6, 'day')))].sort()
      if (repeatDays.length === 0) throw new Error('At least one repeat day is required')
      return {
        id,
        name: assertSessionName(session.name),
        startTime: assertTime(session.startTime),
        durationMinutes: assertInteger(session.durationMinutes, 5, 120, 'duration'),
        repeatDays,
        isEnabled: session.isEnabled === true,
      }
    })
    if (!sessions.some((session) => session.isEnabled)) {
      throw new Error('At least one enabled session is required')
    }
    if (sessionsConflict(sessions)) throw new Error('Session schedule conflict')
    const progressGlobalAyah = rawInput.progressGlobalAyah === undefined
      ? undefined
      : assertInteger(rawInput.progressGlobalAyah, 1, 6236, 'progress ayah')
    return { sessions, progressGlobalAyah }
  }

  async applySessionPlan(
    rawInput: SessionPlanInput,
    reschedule: () => void | Promise<void>,
  ) {
    const input = this.validateSessionPlan(rawInput)
    const plan = this.getPlan()
    if (!plan) throw new Error('Reading plan not found')
    const existingIds = new Set(
      (plan.times as Array<Record<string, unknown>>).map((time) => Number(time.id)),
    )
    for (const session of input.sessions) {
      if (session.id !== undefined && !existingIds.has(session.id)) {
        throw new Error('Session plan item not found')
      }
    }
    const currentIds = new Set(input.sessions.flatMap((session) => session.id ?? []))
    const removedIds = [...existingIds].filter((id) => !currentIds.has(id))
    const activeSession = this.userDb
      .prepare("SELECT reading_time_id AS readingTimeId FROM reading_sessions WHERE status IN ('in_progress','paused') LIMIT 1")
      .get() as { readingTimeId?: number } | undefined
    if (activeSession?.readingTimeId && removedIds.includes(Number(activeSession.readingTimeId))) {
      throw new Error('Active session plan item cannot be removed')
    }

    const today = dateKey()
    this.userDb.exec('BEGIN IMMEDIATE')
    try {
      this.userDb.prepare(
        `DELETE FROM reading_sessions
         WHERE plan_id = ? AND status = 'scheduled' AND scheduled_date >= ?`,
      ).run(plan.id, today)

      if (removedIds.length > 0) {
        const remove = this.userDb.prepare('DELETE FROM reading_times WHERE id = ? AND plan_id = ?')
        for (const id of removedIds) remove.run(id, plan.id)
      }

      const update = this.userDb.prepare(
        `UPDATE reading_times SET session_order = ?, name = ?, start_time = ?,
          duration_minutes = ?, repeat_days = ?, is_enabled = ?, disabled_at_utc = ?
         WHERE id = ? AND plan_id = ?`,
      )
      const insert = this.userDb.prepare(
        `INSERT INTO reading_times (
          plan_id, session_order, name, start_time, duration_minutes,
          repeat_days, is_enabled, disabled_at_utc
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      for (const [index, session] of input.sessions.entries()) {
        const disabledAt = session.isEnabled ? null : isoNow()
        if (session.id !== undefined) {
          update.run(
            index + 1,
            session.name,
            session.startTime,
            session.durationMinutes,
            JSON.stringify(session.repeatDays),
            session.isEnabled ? 1 : 0,
            disabledAt,
            session.id,
            plan.id,
          )
        } else {
          insert.run(
            plan.id,
            index + 1,
            session.name,
            session.startTime,
            session.durationMinutes,
            JSON.stringify(session.repeatDays),
            session.isEnabled ? 1 : 0,
            disabledAt,
          )
        }
      }

      const allDays = [...new Set(input.sessions.flatMap((session) => session.repeatDays))].sort()
      this.userDb.prepare(
        `UPDATE reading_plan SET sessions_per_day = ?, repeat_mode = ?, repeat_days = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        input.sessions.length,
        allDays.length === 7 ? 'daily' : 'custom',
        JSON.stringify(allDays),
        isoNow(),
        plan.id,
      )

      if (input.progressGlobalAyah !== undefined) {
        const ayah = this.quran.getAyahByGlobal(input.progressGlobalAyah)
        if (!ayah) throw new Error('Progress ayah not found')
        this.userDb.prepare(
          `UPDATE reading_progress SET current_surah = ?, current_ayah = ?, current_page = ?,
            current_global_ayah = ?, updated_at = ? WHERE plan_id = ?`,
        ).run(
          ayah.surahNumber,
          ayah.ayahNumber,
          ayah.page,
          ayah.globalNumber,
          isoNow(),
          plan.id,
        )
      }

      this.userDb.prepare(
        `UPDATE smart_suggestions SET status = 'expired'
         WHERE plan_id = ? AND status IN ('pending', 'snoozed')`,
      ).run(plan.id)
      const updated = this.getPlan()
      if (!updated) throw new Error('Updated plan not found')
      const now = new Date()
      for (let offset = 0; offset < 8; offset += 1) {
        const date = new Date(now)
        date.setDate(now.getDate() + offset)
        this.ensureSessionsForDate(updated, date, true)
      }
      await reschedule()
      this.userDb.exec('COMMIT')
      return this.getSessionPlan()
    } catch (error) {
      this.userDb.exec('ROLLBACK')
      try { await reschedule() } catch { /* Keep the original scheduling error. */ }
      throw error
    }
  }

  resetPlan(): { success: true } {
    this.userDb.exec(`
      BEGIN IMMEDIATE;
      DELETE FROM reading_sessions;
      DELETE FROM reading_progress;
      DELETE FROM reading_times;
      DELETE FROM reading_plan;
      COMMIT;
    `)
    return { success: true }
  }

  private isPlanActiveToday(plan: ReturnType<WirdService['getPlan']>, date: Date): boolean {
    if (!plan) return false
    return plan.repeatMode === 'daily' || plan.repeatDays.includes(date.getDay())
  }

  private ensureSessionsForDate(
    plan: NonNullable<ReturnType<WirdService['getPlan']>>,
    date: Date,
    skipPastToday = false,
  ) {
    if (!this.isPlanActiveToday(plan, date)) return
    const scheduledDate = dateKey(date)
    const insert = this.userDb.prepare(
      `INSERT OR IGNORE INTO reading_sessions (
        plan_id, reading_time_id, scheduled_date, scheduled_time,
        session_order, duration_minutes, status
      ) VALUES (?, ?, ?, ?, ?, ?, 'scheduled')`,
    )
    for (const time of plan.times as Array<Record<string, unknown>>) {
      const repeatDays = time.repeatDays as number[]
      if (!Boolean(time.isEnabled) || !repeatDays.includes(date.getDay())) continue
      if (skipPastToday && scheduledDate === dateKey()) {
        const scheduledAt = new Date(`${scheduledDate}T${String(time.startTime)}:00`)
        if (scheduledAt.getTime() <= Date.now()) continue
      }
      insert.run(
        plan.id,
        Number(time.id),
        scheduledDate,
        String(time.startTime),
        Number(time.sessionOrder),
        Number(time.durationMinutes),
      )
    }
  }

  getSessionHistory(limitValue: unknown = 200) {
    const plan = this.getPlan()
    if (!plan) return []
    const limit = assertInteger(limitValue, 1, 500, 'history limit')
    return this.userDb.prepare(
      `SELECT id, plan_id AS planId, reading_time_id AS readingTimeId,
              scheduled_date AS scheduledDate, scheduled_time AS scheduledTime,
              session_order AS sessionOrder, duration_minutes AS durationMinutes,
              postponed_until AS postponedUntil, started_at AS startedAt,
              active_started_at AS activeStartedAt, paused_at AS pausedAt,
              active_seconds AS activeSeconds, completed_at AS completedAt,
              start_surah AS startSurah, start_ayah AS startAyah,
              start_page AS startPage, start_global_ayah AS startGlobalAyah,
              end_surah AS endSurah, end_ayah AS endAyah,
              end_page AS endPage, end_global_ayah AS endGlobalAyah, status
       FROM reading_sessions
       WHERE plan_id = ? AND status IN ('completed', 'ended_early', 'skipped')
       ORDER BY scheduled_date DESC, scheduled_time DESC, id DESC
       LIMIT ?`,
    ).all(plan.id, limit)
  }

  ensureUpcomingSessions(days = 8): void {
    const plan = this.getPlan()
    if (!plan) return
    const today = new Date()
    this.userDb
      .prepare(
        `UPDATE reading_sessions SET status = 'skipped'
         WHERE plan_id = ? AND status = 'scheduled' AND scheduled_date < ?`,
      )
      .run(plan.id, dateKey(today))
    for (let offset = 0; offset < days; offset += 1) {
      const date = new Date(today)
      date.setDate(today.getDate() + offset)
      this.ensureSessionsForDate(plan, date)
    }
  }

  getTodaySessions() {
    const plan = this.getPlan()
    if (!plan || !this.isPlanActiveToday(plan, new Date())) return []
    const today = dateKey()
    const now = isoNow()
    this.ensureUpcomingSessions()

    return this.userDb
      .prepare(
         `SELECT id, plan_id AS planId, scheduled_date AS scheduledDate,
                scheduled_time AS scheduledTime, session_order AS sessionOrder,
                duration_minutes AS durationMinutes,
                postponed_until AS postponedUntil,
                notification_shown_at AS notificationShownAt,
                started_at AS startedAt, active_started_at AS activeStartedAt,
                paused_at AS pausedAt, active_seconds AS activeSeconds,
                completed_at AS completedAt,
                start_global_ayah AS startGlobalAyah, end_global_ayah AS endGlobalAyah,
                status, ? AS queriedAt
         FROM reading_sessions
         WHERE plan_id = ? AND scheduled_date = ?
         ORDER BY CASE status WHEN 'in_progress' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END,
                  COALESCE(postponed_until, scheduled_date || 'T' || scheduled_time || ':00')`,
      )
      .all(now, plan.id, today)
  }

  startSession(sessionIdValue: unknown): Record<string, unknown> {
    const sessionId = assertInteger(sessionIdValue, 1, Number.MAX_SAFE_INTEGER, 'session')
    const session = this.userDb
      .prepare('SELECT * FROM reading_sessions WHERE id = ?')
      .get(sessionId) as Record<string, unknown> | undefined
    if (!session || !['scheduled', 'in_progress', 'paused'].includes(String(session.status))) {
      throw new Error('Session cannot be started')
    }
    const otherInProgress = this.userDb
      .prepare(`SELECT id FROM reading_sessions WHERE status = 'in_progress' AND id != ? LIMIT 1`)
      .get(sessionId) as { id: number } | undefined
    if (otherInProgress) throw new Error('Another session is already in progress')
    const progress = this.userDb
      .prepare('SELECT * FROM reading_progress WHERE plan_id = ?')
      .get(Number(session.plan_id)) as Record<string, unknown>
    const resumed = session.status === 'in_progress' || session.status === 'paused'
    if (session.status === 'scheduled') {
      this.userDb
        .prepare(
          `UPDATE reading_sessions SET
            status = 'in_progress', started_at = ?, active_started_at = ?,
            start_surah = ?, start_ayah = ?, start_page = ?, start_global_ayah = ?
           WHERE id = ?`,
        )
        .run(
          isoNow(),
          isoNow(),
          Number(progress.current_surah),
          Number(progress.current_ayah),
          Number(progress.current_page),
          Number(progress.current_global_ayah),
          sessionId,
        )
    } else if (session.status === 'paused' || !session.active_started_at) {
      this.userDb
        .prepare(
          `UPDATE reading_sessions
           SET status = 'in_progress', active_started_at = ?, paused_at = NULL
           WHERE id = ?`,
        )
        .run(isoNow(), sessionId)
    }
    return { ...(this.getSession(sessionId) as Record<string, unknown>), resumed }
  }

  getSession(sessionId: number) {
    const session = this.userDb
      .prepare(
         `SELECT id, plan_id AS planId, scheduled_date AS scheduledDate,
                scheduled_time AS scheduledTime, session_order AS sessionOrder,
                duration_minutes AS durationMinutes,
                postponed_until AS postponedUntil,
                notification_shown_at AS notificationShownAt,
                pre_session_widget_shown_at AS preSessionWidgetShownAt,
                pre_session_widget_dismissed_at AS preSessionWidgetDismissedAt,
                started_at AS startedAt, active_started_at AS activeStartedAt,
                paused_at AS pausedAt, active_seconds AS activeSeconds,
                completed_at AS completedAt,
                start_surah AS startSurah, start_ayah AS startAyah,
                start_page AS startPage, start_global_ayah AS startGlobalAyah,
                end_surah AS endSurah, end_ayah AS endAyah,
                end_page AS endPage, end_global_ayah AS endGlobalAyah, status
         FROM reading_sessions WHERE id = ?`,
      )
      .get(sessionId)
    if (!session) throw new Error('Session not found')
    return session
  }

  openScheduledSession(sessionIdValue: unknown) {
    const sessionId = assertInteger(sessionIdValue, 1, Number.MAX_SAFE_INTEGER, 'session')
    const session = this.getSession(sessionId) as Record<string, unknown>
    if (!['scheduled', 'in_progress', 'paused'].includes(String(session.status))) {
      throw new Error('Session is not available')
    }
    return session
  }

  postponeSession(sessionIdValue: unknown, untilValue: unknown) {
    const sessionId = assertInteger(sessionIdValue, 1, Number.MAX_SAFE_INTEGER, 'session')
    if (typeof untilValue !== 'string') throw new Error('Invalid postponement time')
    const until = new Date(untilValue)
    if (!Number.isFinite(until.getTime()) || until.getTime() <= Date.now()) {
      throw new Error('Postponement time must be in the future')
    }
    if (until.getTime() > Date.now() + 7 * 24 * 60 * 60 * 1000) {
      throw new Error('Postponement time is too far in the future')
    }
    const session = this.getSession(sessionId) as Record<string, unknown>
    if (session.status !== 'scheduled') throw new Error('Only scheduled sessions can be postponed')
    this.userDb
      .prepare(
        `UPDATE reading_sessions
         SET postponed_until = ?, notification_shown_at = NULL,
             pre_session_widget_shown_at = NULL,
             pre_session_widget_dismissed_at = NULL
         WHERE id = ?`,
      )
      .run(until.toISOString(), sessionId)
    return this.getSession(sessionId)
  }

  getReminderStatus(nowMs = Date.now()) {
    this.ensureUpcomingSessions()
    const sessions = (
      this.userDb
        .prepare(
          `SELECT id FROM reading_sessions
           WHERE status IN ('scheduled', 'in_progress', 'paused')`,
        )
        .all() as Array<{ id: number }>
    ).map((row) => this.getSession(Number(row.id)) as Record<string, unknown>)
    sessions.sort((first, second) => {
      if (['in_progress', 'paused'].includes(String(first.status)) && !['in_progress', 'paused'].includes(String(second.status))) return -1
      if (['in_progress', 'paused'].includes(String(second.status)) && !['in_progress', 'paused'].includes(String(first.status))) return 1
      return this.sessionEffectiveTime(first) - this.sessionEffectiveTime(second)
    })
    const due = sessions.find(
      (session) =>
        session.status === 'scheduled' && this.sessionEffectiveTime(session) <= nowMs,
    )
    return {
      dueSession: due ?? null,
      nextSession: sessions[0] ?? null,
    }
  }

  getNextScheduledSession(nowMs = Date.now()) {
    this.ensureUpcomingSessions()
    const rows = this.userDb
      .prepare(`SELECT id FROM reading_sessions WHERE status = 'scheduled'`)
      .all() as Array<{ id: number }>
    const sessions = rows
      .map((row) => this.getSession(row.id) as Record<string, unknown>)
      .filter((session) => this.sessionEffectiveTime(session) > nowMs)
    sessions.sort((first, second) => this.sessionEffectiveTime(first) - this.sessionEffectiveTime(second))
    return sessions[0] ?? null
  }

  private sessionEffectiveTime(session: Record<string, unknown>): number {
    return sessionEffectiveDate({
      scheduledDate: String(session.scheduledDate),
      scheduledTime: String(session.scheduledTime),
      postponedUntil: session.postponedUntil ? String(session.postponedUntil) : null,
    }).getTime()
  }

  getPreSessionCandidate(sessionIdValue?: unknown) {
    if (!this.getSettings().preSessionWidgetEnabled) return null
    const sessions =
      sessionIdValue === undefined
        ? (this.userDb
            .prepare(
              `SELECT id FROM reading_sessions
               WHERE status = 'scheduled' AND pre_session_widget_shown_at IS NULL`,
            )
            .all() as Array<{ id: number }>)
        : [{ id: assertInteger(sessionIdValue, 1, Number.MAX_SAFE_INTEGER, 'session') }]
    const now = Date.now()
    for (const row of sessions) {
      const session = this.getSession(row.id) as Record<string, unknown>
      if (
        session.status !== 'scheduled' ||
        session.preSessionWidgetShownAt ||
        session.preSessionWidgetDismissedAt
      ) continue
      const remaining = this.sessionEffectiveTime(session) - now
      if (remaining <= 60_000 && remaining >= -5_000) return session
    }
    return null
  }

  markPreSessionWidgetShown(sessionIdValue: unknown): void {
    const sessionId = assertInteger(sessionIdValue, 1, Number.MAX_SAFE_INTEGER, 'session')
    this.userDb
      .prepare(
        `UPDATE reading_sessions SET pre_session_widget_shown_at = ?
         WHERE id = ? AND status = 'scheduled' AND pre_session_widget_shown_at IS NULL`,
      )
      .run(isoNow(), sessionId)
  }

  dismissPreSessionWidget(sessionIdValue: unknown): void {
    const sessionId = assertInteger(sessionIdValue, 1, Number.MAX_SAFE_INTEGER, 'session')
    this.userDb
      .prepare(
        `UPDATE reading_sessions SET pre_session_widget_dismissed_at = ?
         WHERE id = ? AND status = 'scheduled'`,
      )
      .run(isoNow(), sessionId)
  }

  getSessionNeedingNotification(nowMs = Date.now()) {
    const status = this.getReminderStatus(nowMs)
    const due = status.dueSession as Record<string, unknown> | null
    if (!due || due.notificationShownAt) return null
    const lateness = nowMs - this.sessionEffectiveTime(due)
    return lateness >= 0 && lateness <= SESSION_NOTIFICATION_GRACE_MS ? due : null
  }

  markNotificationShown(sessionIdValue: unknown): void {
    const sessionId = assertInteger(sessionIdValue, 1, Number.MAX_SAFE_INTEGER, 'session')
    this.userDb
      .prepare(
        `UPDATE reading_sessions SET notification_shown_at = ?
         WHERE id = ? AND notification_shown_at IS NULL`,
      )
      .run(isoNow(), sessionId)
  }

  saveSessionProgress(sessionIdValue: unknown, globalNumberValue: unknown) {
    const sessionId = assertInteger(sessionIdValue, 1, Number.MAX_SAFE_INTEGER, 'session')
    const globalNumber = assertInteger(globalNumberValue, 1, 6236, 'global ayah')
    const ayah = this.quran.getAyahByGlobal(globalNumber)
    const session = this.getSession(sessionId) as Record<string, unknown>
    if (!ayah || session.status !== 'in_progress') throw new Error('Invalid session progress')
    if (globalNumber < Number(session.startGlobalAyah)) {
      throw new Error('End position cannot precede the session start')
    }
    this.userDb
      .prepare(
        `UPDATE reading_sessions SET
          end_surah = ?, end_ayah = ?, end_page = ?, end_global_ayah = ?
         WHERE id = ?`,
      )
      .run(ayah.surahNumber, ayah.ayahNumber, ayah.page, ayah.globalNumber, sessionId)
    return this.getSession(sessionId)
  }

  private currentActiveSeconds(session: Record<string, unknown>, now = Date.now()): number {
    const stored = Math.max(0, Number(session.activeSeconds ?? session.active_seconds ?? 0))
    const activeStartedAt = session.activeStartedAt ?? session.active_started_at
    if (session.status !== 'in_progress' || !activeStartedAt) return stored
    const started = new Date(String(activeStartedAt)).getTime()
    return stored + (Number.isFinite(started) ? Math.max(0, Math.floor((now - started) / 1000)) : 0)
  }

  suspendActiveSessionTiming() {
    const row = this.userDb
      .prepare(
        `SELECT id FROM reading_sessions
         WHERE status = 'in_progress' AND active_started_at IS NOT NULL
         LIMIT 1`,
      )
      .get() as { id: number } | undefined
    if (!row) return null
    const session = this.getSession(row.id) as Record<string, unknown>
    const activeSeconds = this.currentActiveSeconds(session)
    this.userDb
      .prepare(
        `UPDATE reading_sessions
         SET active_seconds = ?, active_started_at = NULL
         WHERE id = ? AND status = 'in_progress'`,
      )
      .run(activeSeconds, row.id)
    return this.getSession(row.id)
  }

  resumeActiveSessionTiming() {
    const row = this.userDb
      .prepare(
        `SELECT id FROM reading_sessions
         WHERE status = 'in_progress' AND active_started_at IS NULL
         LIMIT 1`,
      )
      .get() as { id: number } | undefined
    if (!row) return null
    this.userDb
      .prepare(
        `UPDATE reading_sessions SET active_started_at = ?
         WHERE id = ? AND status = 'in_progress' AND active_started_at IS NULL`,
      )
      .run(isoNow(), row.id)
    return this.getSession(row.id)
  }

  pauseSession(sessionIdValue: unknown) {
    const sessionId = assertInteger(sessionIdValue, 1, Number.MAX_SAFE_INTEGER, 'session')
    const session = this.getSession(sessionId) as Record<string, unknown>
    if (session.status !== 'in_progress') throw new Error('Only an active session can be paused')
    const now = new Date()
    const activeSeconds = this.currentActiveSeconds(session, now.getTime())
    this.userDb
      .prepare(
        `UPDATE reading_sessions
         SET status = 'paused', active_seconds = ?, active_started_at = NULL, paused_at = ?
         WHERE id = ?`,
      )
      .run(activeSeconds, now.toISOString(), sessionId)
    return this.getSession(sessionId)
  }

  saveReaderState(sessionIdValue: unknown, stateValue: unknown) {
    const sessionId = assertInteger(sessionIdValue, 1, Number.MAX_SAFE_INTEGER, 'session')
    const session = this.getSession(sessionId) as Record<string, unknown>
    if (session.status !== 'in_progress') throw new Error('Reader state requires an active session')
    if (!stateValue || typeof stateValue !== 'object') throw new Error('Invalid reader state')
    const state = stateValue as Record<string, unknown>
    const page = assertInteger(state.page, 1, 604, 'page')
    const selectedGlobalAyah =
      state.selectedGlobalAyah === null || state.selectedGlobalAyah === undefined
        ? null
        : assertInteger(state.selectedGlobalAyah, 1, 6236, 'global ayah')
    if (selectedGlobalAyah !== null && selectedGlobalAyah < Number(session.startGlobalAyah)) {
      throw new Error('Reader position cannot precede the session start')
    }
    const scrollPosition = Number(state.scrollPosition ?? 0)
    if (!Number.isFinite(scrollPosition) || scrollPosition < 0 || scrollPosition > 10_000_000) {
      throw new Error('Invalid scroll position')
    }
    this.userDb
      .prepare(
        `INSERT INTO reader_state (session_id, page, selected_global_ayah, scroll_position, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(session_id) DO UPDATE SET
           page = excluded.page,
           selected_global_ayah = excluded.selected_global_ayah,
           scroll_position = excluded.scroll_position,
           updated_at = excluded.updated_at`,
      )
      .run(sessionId, page, selectedGlobalAyah, scrollPosition, isoNow())
    return this.getReaderState(sessionId)
  }

  getReaderState(sessionIdValue: unknown) {
    const sessionId = assertInteger(sessionIdValue, 1, Number.MAX_SAFE_INTEGER, 'session')
    this.getSession(sessionId)
    const row = this.userDb
      .prepare(
        `SELECT page, selected_global_ayah AS selectedGlobalAyah,
                scroll_position AS scrollPosition, updated_at AS updatedAt
         FROM reader_state WHERE session_id = ?`,
      )
      .get(sessionId)
    return row ?? null
  }

  completeSession(sessionIdValue: unknown, globalNumberValue: unknown) {
    const session = this.saveSessionProgress(sessionIdValue, globalNumberValue) as Record<
      string,
      unknown
    >
    const sessionId = Number(session.id)
    const endGlobal = Number(session.endGlobalAyah)
    const endAyah = this.quran.getAyahByGlobal(endGlobal)
    if (!endAyah) throw new Error('End ayah not found')
    const nextAyah = this.quran.getNextAyah(endGlobal)
    const progressAyah = nextAyah ?? endAyah
    const now = isoNow()
    const activeSeconds = this.currentActiveSeconds(session)
    const plannedSeconds = Number(session.durationMinutes) * 60
    const finalStatus = activeSeconds >= plannedSeconds ? 'completed' : 'ended_early'

    this.userDb.exec('BEGIN IMMEDIATE')
    try {
      this.userDb
        .prepare(
          `UPDATE reading_sessions SET
            status = ?, active_seconds = ?, active_started_at = NULL, completed_at = ?
           WHERE id = ?`,
        )
        .run(finalStatus, activeSeconds, now, sessionId)
      this.userDb
        .prepare(
          `UPDATE reading_progress SET
            current_surah = ?, current_ayah = ?, current_page = ?,
            current_global_ayah = ?, updated_at = ? WHERE plan_id = ?`,
        )
        .run(
          progressAyah.surahNumber,
          progressAyah.ayahNumber,
          progressAyah.page,
          progressAyah.globalNumber,
          now,
          Number(session.planId),
        )
      this.userDb.exec('COMMIT')
    } catch (error) {
      this.userDb.exec('ROLLBACK')
      throw error
    }
    return {
      session: this.getSession(sessionId),
      nextAyah,
      reachedEnd: nextAyah === null,
      completed: finalStatus === 'completed',
    }
  }

  getStatistics() {
    const plan = this.getPlan()
    if (!plan) return null
    const summary = this.userDb
      .prepare(
        `SELECT
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completedSessions,
          SUM(CASE WHEN status IN ('ended_early', 'skipped') THEN 1 ELSE 0 END) AS incompleteSessions,
          COALESCE(CAST(SUM(CASE WHEN status IN ('completed', 'ended_early')
            THEN active_seconds ELSE 0 END) / 60 AS INTEGER), 0) AS totalMinutes,
          COUNT(DISTINCT CASE WHEN status IN ('completed', 'ended_early') THEN scheduled_date END) AS readingDays,
          COALESCE(SUM(CASE WHEN status IN ('completed', 'ended_early')
            THEN end_global_ayah - start_global_ayah + 1 ELSE 0 END), 0) AS ayahsRead,
          COALESCE(SUM(CASE WHEN status IN ('completed', 'ended_early')
            THEN end_page - start_page + 1 ELSE 0 END), 0) AS approximatePages
         FROM reading_sessions WHERE plan_id = ?`,
      )
      .get(plan.id)
    const progress = plan.progress as Record<string, unknown>
    const lastAyah = this.quran.getAyahByGlobal(Number(progress.currentGlobalAyah))
    const trendRows = this.userDb
      .prepare(
        `SELECT scheduled_date AS date,
          COALESCE(CAST(SUM(active_seconds) / 60 AS INTEGER), 0) AS minutes,
          COALESCE(SUM(CASE WHEN end_page IS NOT NULL AND start_page IS NOT NULL
            THEN end_page - start_page + 1 ELSE 0 END), 0) AS pages,
          COUNT(*) AS sessions
         FROM reading_sessions
         WHERE plan_id = ? AND status IN ('completed', 'ended_early')
           AND scheduled_date >= date('now', 'localtime', '-6 days')
         GROUP BY scheduled_date`,
      )
      .all(plan.id) as Array<{ date: string; minutes: number; pages: number; sessions: number }>
    const trendByDate = new Map(trendRows.map((row) => [row.date, row]))
    const weeklyTrend = Array.from({ length: 7 }, (_, index) => {
      const day = new Date()
      day.setHours(12, 0, 0, 0)
      day.setDate(day.getDate() - (6 - index))
      const date = dateKey(day)
      const row = trendByDate.get(date)
      return {
        date,
        minutes: Number(row?.minutes ?? 0),
        pages: Number(row?.pages ?? 0),
        sessions: Number(row?.sessions ?? 0),
      }
    })
    return { ...summary, lastPosition: lastAyah, weeklyTrend }
  }

  getSpiritualMessage(occasionValue: unknown) {
    const allowedOccasions = [
      'app_open',
      'before_session',
      'session_start',
      'session_completed',
      'session_ended_early',
      'session_missed',
      'weekly_summary',
      'surah_completed',
      'quran_completed',
    ]
    if (typeof occasionValue !== 'string' || !allowedOccasions.includes(occasionValue)) {
      throw new Error('Invalid spiritual message occasion')
    }
    const settings = this.getSettings()
    if (!settings.spiritualMessagesEnabled) return null
    let occasion = occasionValue
    let pendingMissedSessionId: number | null = null
    if (occasion === 'app_open') {
      const latestMissed = this.userDb
        .prepare(`SELECT MAX(id) AS id FROM reading_sessions WHERE status = 'skipped'`)
        .get() as { id?: number | null }
      const state = this.userDb
        .prepare(
          'SELECT last_missed_session_id AS lastMissedSessionId FROM spiritual_message_state WHERE id = 1',
        )
        .get() as { lastMissedSessionId?: number | null }
      if (
        latestMissed.id &&
        Number(latestMissed.id) > Number(state.lastMissedSessionId ?? 0)
      ) {
        occasion = 'session_missed'
        pendingMissedSessionId = Number(latestMissed.id)
      }
    }
    const typeClause =
      settings.spiritualContentMode === 'verse_dua'
        ? "AND type IN ('verse', 'dua', 'dhikr')"
        : settings.spiritualContentMode === 'hadith'
          ? "AND type = 'hadith'"
          : settings.spiritualContentMode === 'encouragement'
            ? "AND type = 'encouragement'"
            : ''
    const last = this.userDb
      .prepare('SELECT last_message_id AS id FROM spiritual_message_state WHERE id = 1')
      .get() as { id?: number | null } | undefined
    const select = (excludeLast: boolean) =>
      this.userDb
        .prepare(
          `SELECT * FROM spiritual_messages
           WHERE enabled = 1
             AND instr(',' || occasion || ',', ',' || ? || ',') > 0
             ${typeClause}
             ${excludeLast && last?.id ? 'AND id != ?' : ''}
           ORDER BY RANDOM() LIMIT 1`,
        )
        .get(...(excludeLast && last?.id ? [occasion, last.id] : [occasion])) as
        | Record<string, unknown>
        | undefined
    const row = select(true) ?? select(false)
    if (!row) return null
    this.userDb
      .prepare(
        `UPDATE spiritual_message_state
         SET last_message_id = ?,
             last_missed_session_id = COALESCE(?, last_missed_session_id)
         WHERE id = 1`,
      )
      .run(Number(row.id), pendingMissedSessionId)
    let text = row.text ? String(row.text) : ''
    let source = row.source ? String(row.source) : ''
    let reference = row.reference ? String(row.reference) : ''
    if (row.type === 'verse') {
      const surah = Number(row.surah_number)
      const start = Number(row.ayah_start)
      const end = Number(row.ayah_end ?? row.ayah_start)
      const ayahs = Array.from({ length: end - start + 1 }, (_, index) =>
        this.quran.getAyah(surah, start + index),
      ).filter((ayah): ayah is QuranAyah => Boolean(ayah))
      if (!ayahs.length) return null
      text = ayahs.map((ayah) => ayah.text).join(' ')
      source = 'القرآن الكريم'
      reference = `سورة ${ayahs[0].surahName}، ${start === end ? `الآية ${start}` : `الآيات ${start}–${end}`}`
    }
    return {
      id: Number(row.id),
      type: String(row.type),
      text,
      source,
      reference,
      narrator: row.narrator ? String(row.narrator) : null,
      grade: row.grade ? String(row.grade) : null,
      reviewUrl: row.review_url ? String(row.review_url) : null,
      occasion,
    }
  }

  getSettings() {
    const row = this.userDb.prepare('SELECT * FROM settings WHERE id = 1').get() as Record<
      string,
      unknown
    >
    return {
      theme: row.theme,
      quranFontSize: Number(row.quran_font_size),
      mushafZoom: Math.max(80, Number(row.mushaf_zoom)),
      readerPageMode: (
        ['single', 'spread'].includes(String(row.reader_page_mode))
          ? String(row.reader_page_mode)
          : 'auto'
      ) as 'auto' | 'single' | 'spread',
      readerFitMode: (
        ['width', 'custom'].includes(String(row.reader_fit_mode))
          ? String(row.reader_fit_mode)
          : 'height'
      ) as 'height' | 'width' | 'custom',
      showAyahNumbers: Boolean(row.show_ayah_numbers),
      lastOpenedPage: Number(row.last_opened_page),
      startupEnabled: Boolean(row.startup_enabled),
      notificationsEnabled: Boolean(row.notifications_enabled),
      preSessionWidgetEnabled: Boolean(row.pre_session_widget_enabled),
      spiritualAudioEnabled: Boolean(row.spiritual_audio_enabled),
      spiritualMessagesEnabled: Boolean(row.spiritual_messages_enabled),
      smartSuggestionsEnabled: Boolean(row.smart_suggestions_enabled),
      selectedTafsirId: (
        ['saadi', 'muyassar', 'ibn-kathir', 'tabari', 'qurtubi'].includes(String(row.selected_tafsir_id))
          ? String(row.selected_tafsir_id)
          : 'saadi'
      ) as 'saadi' | 'muyassar' | 'ibn-kathir' | 'tabari' | 'qurtubi',
      spiritualContentMode: (
        ['verse_dua', 'hadith', 'encouragement'].includes(
          String(row.spiritual_content_mode),
        )
          ? String(row.spiritual_content_mode)
          : 'all'
      ) as 'all' | 'verse_dua' | 'hadith' | 'encouragement',
      closeBehavior: row.close_behavior === 'quit' ? 'quit' : 'tray',
    }
  }

  updateSettings(input: SettingsInput) {
    if (!input || typeof input !== 'object') throw new Error('Invalid settings')
    const current = this.getSettings()
    const theme: 'light' | 'dark' =
      input.theme === undefined
        ? current.theme === 'dark'
          ? 'dark'
          : 'light'
        : input.theme === 'light' || input.theme === 'dark'
          ? input.theme
          : (() => {
              throw new Error('Invalid theme')
            })()
    const quranFontSize =
      input.quranFontSize === undefined
        ? current.quranFontSize
        : assertInteger(input.quranFontSize, 18, 64, 'font size')
    const mushafZoom =
      input.mushafZoom === undefined
        ? current.mushafZoom
        : assertInteger(input.mushafZoom, 80, 160, 'mushaf zoom')
    const readerPageMode =
      input.readerPageMode === undefined
        ? current.readerPageMode
        : ['auto', 'single', 'spread'].includes(input.readerPageMode)
          ? input.readerPageMode
          : (() => { throw new Error('Invalid reader page mode') })()
    const readerFitMode =
      input.readerFitMode === undefined
        ? current.readerFitMode
        : ['height', 'width', 'custom'].includes(input.readerFitMode)
          ? input.readerFitMode
          : (() => { throw new Error('Invalid reader fit mode') })()
    const showAyahNumbers =
      input.showAyahNumbers === undefined ? current.showAyahNumbers : Boolean(input.showAyahNumbers)
    const lastOpenedPage =
      input.lastOpenedPage === undefined
        ? current.lastOpenedPage
        : assertInteger(input.lastOpenedPage, 1, 604, 'last opened page')
    const startupEnabled =
      input.startupEnabled === undefined ? current.startupEnabled : Boolean(input.startupEnabled)
    const notificationsEnabled =
      input.notificationsEnabled === undefined
        ? current.notificationsEnabled
        : Boolean(input.notificationsEnabled)
    const preSessionWidgetEnabled =
      input.preSessionWidgetEnabled === undefined
        ? current.preSessionWidgetEnabled
        : Boolean(input.preSessionWidgetEnabled)
    const spiritualAudioEnabled =
      input.spiritualAudioEnabled === undefined
        ? current.spiritualAudioEnabled
        : Boolean(input.spiritualAudioEnabled)
    const spiritualMessagesEnabled =
      input.spiritualMessagesEnabled === undefined
        ? current.spiritualMessagesEnabled
        : Boolean(input.spiritualMessagesEnabled)
    const smartSuggestionsEnabled =
      input.smartSuggestionsEnabled === undefined
        ? current.smartSuggestionsEnabled
        : Boolean(input.smartSuggestionsEnabled)
    const selectedTafsirId =
      input.selectedTafsirId === undefined
        ? current.selectedTafsirId
        : ['saadi', 'muyassar', 'ibn-kathir', 'tabari', 'qurtubi'].includes(input.selectedTafsirId)
          ? input.selectedTafsirId
          : (() => { throw new Error('Invalid tafsir id') })()
    const spiritualContentMode =
      input.spiritualContentMode === undefined
        ? current.spiritualContentMode
        : ['all', 'verse_dua', 'hadith', 'encouragement'].includes(input.spiritualContentMode)
          ? input.spiritualContentMode
          : (() => {
              throw new Error('Invalid spiritual content mode')
            })()
    const closeBehavior =
      input.closeBehavior === undefined
        ? current.closeBehavior
        : input.closeBehavior === 'tray' || input.closeBehavior === 'quit'
          ? input.closeBehavior
          : (() => {
              throw new Error('Invalid close behavior')
            })()
    this.userDb
      .prepare(
        `UPDATE settings SET
          theme = ?, quran_font_size = ?, mushaf_zoom = ?, reader_page_mode = ?, reader_fit_mode = ?, show_ayah_numbers = ?, last_opened_page = ?,
          startup_enabled = ?, notifications_enabled = ?, pre_session_widget_enabled = ?,
          spiritual_audio_enabled = ?, spiritual_messages_enabled = ?, smart_suggestions_enabled = ?, selected_tafsir_id = ?, spiritual_content_mode = ?,
          close_behavior = ?
         WHERE id = 1`,
      )
      .run(
        theme,
        quranFontSize,
        mushafZoom,
        readerPageMode,
        readerFitMode,
        showAyahNumbers ? 1 : 0,
        lastOpenedPage,
        startupEnabled ? 1 : 0,
        notificationsEnabled ? 1 : 0,
        preSessionWidgetEnabled ? 1 : 0,
        spiritualAudioEnabled ? 1 : 0,
        spiritualMessagesEnabled ? 1 : 0,
        smartSuggestionsEnabled ? 1 : 0,
        selectedTafsirId,
        spiritualContentMode,
        closeBehavior,
      )
    return this.getSettings()
  }
}
