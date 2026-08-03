import type { DatabaseSync } from 'node:sqlite'
import type { UserDatabase } from '../database/user-database'

const DAY_MS = 86_400_000
const RULE_VERSION = 1
const WINDOW_DAYS = 14
const SNOOZE_DAYS = 7
const DISMISS_DAYS = 30
const APPLIED_COOLDOWN_DAYS = 14

export type InsightPeriod = 'morning' | 'afternoon' | 'evening' | 'night'
export type SuggestionType =
  | 'change_session_time'
  | 'decrease_duration'
  | 'increase_duration'
  | 'reduce_daily_sessions'

export type InsightSession = {
  id: number
  planId: number
  scheduledDate: string
  scheduledTime: string
  sessionOrder: number
  durationMinutes: number
  postponedUntil: string | null
  startedAt: string | null
  completedAt: string | null
  activeSeconds: number
  status: string
}

export type InsightPlan = {
  id: number
  sessionsPerDay: number
  repeatMode: 'daily' | 'custom'
  repeatDays: number[]
  updatedAt: string
  times: Array<{ sessionOrder: number; startTime: string; durationMinutes: number }>
}

export type SmartSummary = {
  windowDays: 14
  scheduledSessions: number
  completedSessions: number
  completionRate: number
  totalActiveSeconds: number
  medianCompletedSeconds: number
  postponedSessions: number
  endedEarlySessions: number
  bestPeriod: InsightPeriod | null
  enoughDataForSuggestion: boolean
  insufficientDataMessage: string | null
}

type SuggestionChange =
  | { type: 'change_session_time'; sessionOrder: number; currentTime: string; suggestedTime: string; durationMinutes: number }
  | { type: 'decrease_duration'; sessionOrder: number; startTime: string; currentDuration: number; suggestedDuration: number }
  | { type: 'increase_duration'; sessionOrder: number; startTime: string; currentDuration: number; suggestedDuration: number }
  | { type: 'reduce_daily_sessions'; currentCount: number; suggestedCount: number; keepSessionOrders: number[]; preferredSessionOrder: number }

export type SmartSuggestion = {
  id: number
  type: SuggestionType
  status: 'pending' | 'snoozed'
  evidence: Record<string, number | string | number[]>
  suggestedChange: SuggestionChange
  generatedAtUtc: string
  snoozedUntilUtc: string | null
  expiresAtUtc: string
}

type Candidate = {
  type: SuggestionType
  confidence: number
  priority: number
  evidence: Record<string, number | string | number[]>
  change: SuggestionChange
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function localDateTime(dateKey: string, time: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  return new Date(year, month - 1, day, hour, minute)
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

export function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step
}

function periodForHour(hour: number): InsightPeriod {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 22) return 'evening'
  return 'night'
}

export function classifySessionPeriod(session: InsightSession): InsightPeriod {
  if (session.startedAt) return periodForHour(new Date(session.startedAt).getHours())
  return periodForHour(Number(session.scheduledTime.slice(0, 2)))
}

function concluded(rows: InsightSession[]): InsightSession[] {
  return rows.filter((row) => row.status === 'completed' || row.status === 'ended_early')
}

export function buildSmartSummary(rows: InsightSession[], enoughData: boolean): SmartSummary {
  const completed = rows.filter((row) => row.status === 'completed')
  const periodStats = new Map<InsightPeriod, { total: number; completed: number }>()
  for (const row of rows) {
    const period = classifySessionPeriod(row)
    const stats = periodStats.get(period) ?? { total: 0, completed: 0 }
    stats.total += 1
    if (row.status === 'completed') stats.completed += 1
    periodStats.set(period, stats)
  }
  const rankedPeriods = [...periodStats.entries()]
    .filter(([, stats]) => stats.total >= 2)
    .sort((a, b) => b[1].completed / b[1].total - a[1].completed / a[1].total || b[1].total - a[1].total)
  return {
    windowDays: 14,
    scheduledSessions: rows.length,
    completedSessions: completed.length,
    completionRate: rows.length ? completed.length / rows.length : 0,
    totalActiveSeconds: rows.reduce((sum, row) => sum + Math.max(0, row.activeSeconds), 0),
    medianCompletedSeconds: median(completed.map((row) => row.activeSeconds)),
    postponedSessions: rows.filter((row) => Boolean(row.postponedUntil)).length,
    endedEarlySessions: rows.filter((row) => row.status === 'ended_early').length,
    bestPeriod: completed.length >= 3 ? rankedPeriods[0]?.[0] ?? null : null,
    enoughDataForSuggestion: enoughData,
    insufficientDataMessage: enoughData
      ? null
      : 'نحتاج إلى مزيد من الجلسات حتى نفهم نمط قراءتك ونقدم اقتراحًا مناسبًا.',
  }
}

function minutesOfDay(time: string): number {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

function timeFromMinutes(value: number): string {
  const normalized = ((value % 1440) + 1440) % 1440
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`
}

function conflicts(plan: InsightPlan, order: number, proposed: number, duration: number): boolean {
  return plan.times.some((time) => {
    if (time.sessionOrder === order) return false
    const other = minutesOfDay(time.startTime)
    return proposed < other + time.durationMinutes && other < proposed + duration
  })
}

export function selectSuggestion(rows: InsightSession[], plan: InsightPlan, now = new Date()): Candidate | null {
  const candidates: Candidate[] = []
  const bySlot = new Map<number, InsightSession[]>()
  for (const row of rows) bySlot.set(row.sessionOrder, [...(bySlot.get(row.sessionOrder) ?? []), row])

  for (const time of plan.times) {
    const slotRows = bySlot.get(time.sessionOrder) ?? []
    const finished = concluded(slotRows)
    const completed = slotRows.filter((row) => row.status === 'completed')
    const endedEarlyRate = finished.length
      ? slotRows.filter((row) => row.status === 'ended_early').length / finished.length
      : 0
    const medianFinishedMinutes = median(finished.map((row) => row.activeSeconds / 60))
    if (completed.length >= 5 && endedEarlyRate >= .4 && medianFinishedMinutes < time.durationMinutes * .7) {
      const suggested = Math.max(5, Math.max(time.durationMinutes - 10, roundTo(medianFinishedMinutes, 5)))
      if (suggested <= time.durationMinutes - 5) {
        candidates.push({
          type: 'decrease_duration', priority: 2,
          confidence: finished.length + endedEarlyRate * 10 + (time.durationMinutes - medianFinishedMinutes) / 5,
          evidence: { sampleSize: finished.length, completedCount: completed.length, endedEarlyRate, medianActiveMinutes: medianFinishedMinutes, planUpdatedAt: plan.updatedAt },
          change: { type: 'decrease_duration', sessionOrder: time.sessionOrder, startTime: time.startTime, currentDuration: time.durationMinutes, suggestedDuration: suggested },
        })
      }
    }

    const exceededRate = completed.length
      ? completed.filter((row) => row.activeSeconds >= time.durationMinutes * 60 + 1).length / completed.length
      : 0
    const medianCompletedMinutes = median(completed.map((row) => row.activeSeconds / 60))
    if (completed.length >= 5 && exceededRate >= .6 && medianCompletedMinutes >= Math.max(time.durationMinutes * 1.2, time.durationMinutes + 5) && time.durationMinutes < 60) {
      candidates.push({
        type: 'increase_duration', priority: 2,
        confidence: completed.length + exceededRate * 10 + (medianCompletedMinutes - time.durationMinutes) / 5,
        evidence: { sampleSize: completed.length, exceededRate, medianActiveMinutes: medianCompletedMinutes, planUpdatedAt: plan.updatedAt },
        change: { type: 'increase_duration', sessionOrder: time.sessionOrder, startTime: time.startTime, currentDuration: time.durationMinutes, suggestedDuration: Math.min(60, time.durationMinutes + 5) },
      })
    }

    const started = slotRows.filter((row) => row.startedAt)
    const completionRate = slotRows.length ? completed.length / slotRows.length : 0
    if (slotRows.length >= 5 && started.length >= 5 && completionRate < .4) {
      const delays = started.map((row) => (new Date(row.startedAt as string).getTime() - localDateTime(row.scheduledDate, row.scheduledTime).getTime()) / 60_000)
      const medianDelay = median(delays)
      const actualMinutes = started.map((row) => {
        const date = new Date(row.startedAt as string)
        return date.getHours() * 60 + date.getMinutes()
      })
      const medianActual = median(actualMinutes)
      const dispersion = Math.max(...actualMinutes.map((value) => Math.abs(value - medianActual)))
      const proposed = roundTo(medianActual, 15)
      if (medianDelay >= 30 && dispersion <= 45 && !conflicts(plan, time.sessionOrder, proposed, time.durationMinutes)) {
        candidates.push({
          type: 'change_session_time', priority: 3,
          confidence: started.length + medianDelay / 15 + (45 - dispersion) / 10,
          evidence: { sampleSize: started.length, completionRate, medianDelayMinutes: medianDelay, dispersionMinutes: dispersion, planUpdatedAt: plan.updatedAt },
          change: { type: 'change_session_time', sessionOrder: time.sessionOrder, currentTime: time.startTime, suggestedTime: timeFromMinutes(proposed), durationMinutes: time.durationMinutes },
        })
      }
    }
  }

  const firstDate = rows.length ? localDateTime(rows.map((row) => row.scheduledDate).sort()[0], '00:00') : now
  const hasFourteenDays = now.getTime() - firstDate.getTime() >= 13 * DAY_MS
  if (plan.sessionsPerDay >= 2 && hasFourteenDays && rows.length > 0) {
    const overall = rows.filter((row) => row.status === 'completed').length / rows.length
    const slotRates = [...bySlot.entries()].map(([order, items]) => ({ order, total: items.length, rate: items.filter((row) => row.status === 'completed').length / items.length }))
    const best = slotRates.sort((a, b) => b.rate - a.rate)[0]
    const worst = [...slotRates].sort((a, b) => a.rate - b.rate)[0]
    if (overall < .5 && best && worst && best.rate >= .7 && best.rate - worst.rate >= .3) {
      const keep = plan.times.map((time) => time.sessionOrder).filter((order) => order !== worst.order)
      candidates.push({
        type: 'reduce_daily_sessions', priority: 1,
        confidence: rows.length / 2 + (best.rate - worst.rate) * 10,
        evidence: { sampleSize: rows.length, completionRate: overall, bestSessionOrder: best.order, bestCompletionRate: best.rate, removedSessionOrder: worst.order, planUpdatedAt: plan.updatedAt },
        change: { type: 'reduce_daily_sessions', currentCount: plan.sessionsPerDay, suggestedCount: plan.sessionsPerDay - 1, keepSessionOrders: keep, preferredSessionOrder: best.order },
      })
    }
  }

  return candidates.sort((a, b) => b.confidence - a.confidence || b.priority - a.priority)[0] ?? null
}

function parseJsonObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'string' || value.length > 20_000) throw new Error('Invalid suggestion data')
  const parsed = JSON.parse(value) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid suggestion data')
  return parsed as Record<string, unknown>
}

function isSuggestionType(value: unknown): value is SuggestionType {
  return ['change_session_time', 'decrease_duration', 'increase_duration', 'reduce_daily_sessions'].includes(String(value))
}

function validateEvidence(value: unknown): SmartSuggestion['evidence'] {
  const object = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
  if (!object || Object.entries(object).some(([key, item]) => {
    if (!key || key.length > 80) return true
    if (typeof item === 'number') return !Number.isFinite(item)
    if (typeof item === 'string') return item.length > 200
    return !Array.isArray(item) || item.length > 20 || item.some((entry) => !Number.isFinite(entry))
  })) throw new Error('Invalid suggestion evidence')
  return object as SmartSuggestion['evidence']
}

function validateSuggestionChange(value: unknown, expectedType: SuggestionType): SuggestionChange {
  const change = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
  if (!change || change.type !== expectedType) throw new Error('Invalid suggestion change')
  const validOrder = (order: unknown) => Number.isSafeInteger(order) && Number(order) > 0
  const validTime = (time: unknown) => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  const validDuration = (duration: unknown) => Number.isInteger(duration) && Number(duration) >= 5 && Number(duration) <= 60
  if (expectedType === 'change_session_time') {
    if (!validOrder(change.sessionOrder) || !validTime(change.currentTime) || !validTime(change.suggestedTime) || !validDuration(change.durationMinutes)) throw new Error('Invalid suggestion change')
  } else if (expectedType === 'decrease_duration' || expectedType === 'increase_duration') {
    if (!validOrder(change.sessionOrder) || !validTime(change.startTime) || !validDuration(change.currentDuration) || !validDuration(change.suggestedDuration)) throw new Error('Invalid suggestion change')
  } else {
    if (!Number.isInteger(change.currentCount) || !Number.isInteger(change.suggestedCount) || !validOrder(change.preferredSessionOrder) || !Array.isArray(change.keepSessionOrders) || change.keepSessionOrders.some((order) => !validOrder(order))) throw new Error('Invalid suggestion change')
  }
  return change as unknown as SuggestionChange
}

function mapSession(row: Record<string, unknown>): InsightSession {
  return {
    id: Number(row.id), planId: Number(row.plan_id), scheduledDate: String(row.scheduled_date),
    scheduledTime: String(row.scheduled_time), sessionOrder: Number(row.session_order),
    durationMinutes: Number(row.duration_minutes), postponedUntil: row.postponed_until ? String(row.postponed_until) : null,
    startedAt: row.started_at ? String(row.started_at) : null, completedAt: row.completed_at ? String(row.completed_at) : null,
    activeSeconds: Number(row.active_seconds ?? 0), status: String(row.status),
  }
}

export class SmartInsightsService {
  constructor(
    private readonly getUserDatabase: () => UserDatabase,
    private readonly onScheduleChanged: () => void | Promise<void>,
  ) {}

  private get db(): DatabaseSync { return this.getUserDatabase().database }

  private plan(): InsightPlan | null {
    const row = this.db.prepare('SELECT * FROM reading_plan WHERE active = 1 ORDER BY id DESC LIMIT 1').get() as Record<string, unknown> | undefined
    if (!row) return null
    const times = this.db.prepare('SELECT session_order, start_time, duration_minutes FROM reading_times WHERE plan_id = ? ORDER BY session_order').all(Number(row.id)) as Array<Record<string, unknown>>
    return { id: Number(row.id), sessionsPerDay: Number(row.sessions_per_day), repeatMode: row.repeat_mode as 'daily' | 'custom', repeatDays: JSON.parse(String(row.repeat_days)) as number[], updatedAt: String(row.updated_at), times: times.map((time) => ({ sessionOrder: Number(time.session_order), startTime: String(time.start_time), durationMinutes: Number(time.duration_minutes) })) }
  }

  private rows(planId: number, now = new Date()): InsightSession[] {
    const start = addDays(now, -(WINDOW_DAYS - 1))
    return (this.db.prepare(`SELECT * FROM reading_sessions WHERE plan_id = ? AND scheduled_date BETWEEN ? AND ? ORDER BY scheduled_date, scheduled_time`).all(planId, localDateKey(start), localDateKey(now)) as Array<Record<string, unknown>>).map(mapSession)
  }

  private enough(rows: InsightSession[], now: Date): boolean {
    const first = rows.map((row) => row.scheduledDate).sort()[0]
    const ageEnough = first ? now.getTime() - localDateTime(first, '00:00').getTime() >= 13 * DAY_MS : false
    return (ageEnough || rows.length >= 10) && rows.filter((row) => row.status === 'completed').length >= 5
  }

  getSummary(now = new Date()): SmartSummary | null {
    const plan = this.plan()
    if (!plan) return null
    const rows = this.rows(plan.id, now)
    return buildSmartSummary(rows, this.enough(rows, now))
  }

  private mapSuggestion(row: Record<string, unknown>): SmartSuggestion {
    const type = row.type
    if (!isSuggestionType(type)) throw new Error('Invalid suggestion type')
    const evidence = validateEvidence(parseJsonObject(row.evidence_json))
    const change = validateSuggestionChange(parseJsonObject(row.suggested_change_json), type)
    return { id: Number(row.id), type, status: row.status as 'pending' | 'snoozed', evidence, suggestedChange: change, generatedAtUtc: String(row.generated_at_utc), snoozedUntilUtc: row.snoozed_until_utc ? String(row.snoozed_until_utc) : null, expiresAtUtc: String(row.expires_at_utc) }
  }

  getSuggestion(now = new Date()): SmartSuggestion | null {
    const plan = this.plan()
    if (!plan) return null
    const enabled = this.db.prepare('SELECT smart_suggestions_enabled AS enabled FROM settings WHERE id = 1').get() as { enabled: number }
    if (!Boolean(enabled.enabled)) return null
    const nowIso = now.toISOString()
    this.db.prepare(`UPDATE smart_suggestions SET status = 'expired' WHERE plan_id = ? AND status IN ('pending','snoozed') AND expires_at_utc <= ?`).run(plan.id, nowIso)
    const existing = this.db.prepare(`SELECT * FROM smart_suggestions WHERE plan_id = ? AND status IN ('pending','snoozed') ORDER BY id DESC LIMIT 1`).get(plan.id) as Record<string, unknown> | undefined
    if (existing) {
      const evidence = parseJsonObject(existing.evidence_json)
      if (evidence.planUpdatedAt !== plan.updatedAt) {
        this.db.prepare(`UPDATE smart_suggestions SET status = 'expired' WHERE id = ?`).run(Number(existing.id))
      } else if (existing.status === 'snoozed' && String(existing.snoozed_until_utc) > nowIso) return null
      else {
        if (existing.status === 'snoozed') this.db.prepare(`UPDATE smart_suggestions SET status = 'pending', snoozed_until_utc = NULL WHERE id = ?`).run(Number(existing.id))
        return this.mapSuggestion({ ...existing, status: 'pending', snoozed_until_utc: null })
      }
    }
    const applied = this.db.prepare(`SELECT applied_at_utc FROM smart_suggestions WHERE plan_id = ? AND status = 'applied' AND applied_at_utc > ? LIMIT 1`).get(plan.id, new Date(now.getTime() - APPLIED_COOLDOWN_DAYS * DAY_MS).toISOString())
    const rows = this.rows(plan.id, now)
    if (applied || !this.enough(rows, now)) return null
    const candidate = selectSuggestion(rows, plan, now)
    if (!candidate) return null
    const dismissed = this.db.prepare(`SELECT id FROM smart_suggestions WHERE plan_id = ? AND type = ? AND status = 'dismissed' AND dismissed_at_utc > ? LIMIT 1`).get(plan.id, candidate.type, new Date(now.getTime() - DISMISS_DAYS * DAY_MS).toISOString())
    if (dismissed) return null
    validateEvidence(candidate.evidence)
    validateSuggestionChange(candidate.change, candidate.type)
    const start = addDays(now, -(WINDOW_DAYS - 1)).toISOString()
    const expires = addDays(now, 30).toISOString()
    const result = this.db.prepare(`INSERT INTO smart_suggestions (plan_id,type,status,rule_version,window_start_utc,window_end_utc,evidence_json,suggested_change_json,generated_at_utc,expires_at_utc) VALUES (?,?,'pending',?,?,?,?,?,?,?)`).run(plan.id, candidate.type, RULE_VERSION, start, nowIso, JSON.stringify(candidate.evidence), JSON.stringify(candidate.change), nowIso, expires)
    const saved = this.db.prepare('SELECT * FROM smart_suggestions WHERE id = ?').get(Number(result.lastInsertRowid)) as Record<string, unknown>
    return this.mapSuggestion(saved)
  }

  snoozeSuggestion(idValue: unknown, now = new Date()): { success: true } {
    const id = Number(idValue)
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid suggestion id')
    const result = this.db.prepare(`UPDATE smart_suggestions SET status='snoozed', snoozed_until_utc=? WHERE id=? AND status='pending'`).run(addDays(now, SNOOZE_DAYS).toISOString(), id)
    if (Number(result.changes) !== 1) throw new Error('Suggestion is not available')
    return { success: true }
  }

  dismissSuggestion(idValue: unknown, now = new Date()): { success: true } {
    const id = Number(idValue)
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid suggestion id')
    const result = this.db.prepare(`UPDATE smart_suggestions SET status='dismissed', dismissed_at_utc=?, snoozed_until_utc=NULL WHERE id=? AND status IN ('pending','snoozed')`).run(now.toISOString(), id)
    if (Number(result.changes) !== 1) throw new Error('Suggestion is not available')
    return { success: true }
  }

  async applySuggestion(input: unknown, now = new Date()): Promise<{ success: true }> {
    if (!input || typeof input !== 'object') throw new Error('Invalid suggestion input')
    const value = input as Record<string, unknown>
    const id = Number(value.suggestionId)
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid suggestion id')
    const row = this.db.prepare(`SELECT * FROM smart_suggestions WHERE id=? AND status='pending' AND expires_at_utc>?`).get(id, now.toISOString()) as Record<string, unknown> | undefined
    const plan = this.plan()
    if (!row || !plan || Number(row.plan_id) !== plan.id) throw new Error('Suggestion is not available')
    const enabled = this.db.prepare('SELECT smart_suggestions_enabled AS enabled FROM settings WHERE id=1').get() as { enabled: number }
    if (!Boolean(enabled.enabled)) throw new Error('Smart suggestions are disabled')
    const suggestion = this.mapSuggestion(row)
    if (suggestion.evidence.planUpdatedAt !== plan.updatedAt) {
      this.db.prepare(`UPDATE smart_suggestions SET status='expired' WHERE id=?`).run(id)
      throw new Error('Plan changed since this suggestion was created')
    }
    const change = suggestion.suggestedChange
    const nowIso = now.toISOString()
    this.db.exec('BEGIN IMMEDIATE')
    try {
      if (change.type === 'change_session_time') {
        const proposed = typeof value.startTime === 'string' ? value.startTime : change.suggestedTime
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(proposed) || conflicts(plan, change.sessionOrder, minutesOfDay(proposed), change.durationMinutes)) throw new Error('Invalid suggested time')
        this.db.prepare('UPDATE reading_times SET start_time=? WHERE plan_id=? AND session_order=?').run(proposed, plan.id, change.sessionOrder)
      } else if (change.type === 'decrease_duration' || change.type === 'increase_duration') {
        const duration = value.durationMinutes === undefined ? change.suggestedDuration : Number(value.durationMinutes)
        const validDecrease = change.type === 'decrease_duration' && Number.isInteger(duration) && duration >= 5 && duration <= change.currentDuration - 5 && duration >= change.currentDuration - 10
        const validIncrease = change.type === 'increase_duration' && duration === change.currentDuration + 5 && duration <= 60
        if (!validDecrease && !validIncrease) throw new Error('Invalid suggested duration')
        this.db.prepare('UPDATE reading_times SET duration_minutes=? WHERE plan_id=? AND session_order=?').run(duration, plan.id, change.sessionOrder)
      } else {
        const keep = Array.isArray(value.keepSessionOrders) ? value.keepSessionOrders.map(Number) : change.keepSessionOrders
        if (keep.length !== change.suggestedCount || new Set(keep).size !== keep.length || keep.some((order) => !plan.times.some((time) => time.sessionOrder === order))) throw new Error('Invalid sessions to keep')
        const keptTimes = plan.times.filter((time) => keep.includes(time.sessionOrder)).sort((a, b) => a.sessionOrder - b.sessionOrder)
        this.db.prepare('DELETE FROM reading_times WHERE plan_id=?').run(plan.id)
        const insert = this.db.prepare('INSERT INTO reading_times (plan_id,session_order,start_time,duration_minutes) VALUES (?,?,?,?)')
        keptTimes.forEach((time, index) => insert.run(plan.id, index + 1, time.startTime, time.durationMinutes))
        this.db.prepare('UPDATE reading_plan SET sessions_per_day=? WHERE id=?').run(change.suggestedCount, plan.id)
      }
      this.db.prepare('UPDATE reading_plan SET updated_at=? WHERE id=?').run(nowIso, plan.id)
      const today = localDateKey(now)
      const currentTime = timeFromMinutes(now.getHours() * 60 + now.getMinutes())
      this.db.prepare(`DELETE FROM reading_sessions WHERE plan_id=? AND status='scheduled' AND (scheduled_date > ? OR (scheduled_date = ? AND (scheduled_time >= ? OR postponed_until IS NOT NULL)))`).run(plan.id, today, today, currentTime)
      const refreshed = this.plan()
      if (!refreshed) throw new Error('Plan is unavailable')
      const insertSession = this.db.prepare(`INSERT OR IGNORE INTO reading_sessions (plan_id,scheduled_date,scheduled_time,session_order,duration_minutes,status) VALUES (?,?,?,?,?,'scheduled')`)
      for (let offset = 0; offset < 8; offset += 1) {
        const date = addDays(now, offset)
        if (refreshed.repeatMode === 'custom' && !refreshed.repeatDays.includes(date.getDay())) continue
        for (const time of refreshed.times) {
          if (offset === 0 && time.startTime < currentTime) continue
          insertSession.run(plan.id, localDateKey(date), time.startTime, time.sessionOrder, time.durationMinutes)
        }
      }
      await this.onScheduleChanged()
      this.db.prepare(`UPDATE smart_suggestions SET status='applied', applied_at_utc=?, snoozed_until_utc=NULL WHERE id=?`).run(nowIso, id)
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
    return { success: true }
  }
}
