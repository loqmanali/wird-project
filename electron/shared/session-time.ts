export type LocalSessionTime = {
  scheduledDate: string
  scheduledTime: string
  postponedUntil?: string | null
}

export type LocalDateTimeParts = {
  date: string
  time: string
}

export function planClockTo24Hour(
  hourValue: number,
  minuteValue: number,
  period: 'am' | 'pm',
): string {
  if (!Number.isInteger(hourValue) || hourValue < 1 || hourValue > 12) {
    throw new Error('Invalid 12-hour clock hour')
  }
  if (!Number.isInteger(minuteValue) || minuteValue < 0 || minuteValue > 59) {
    throw new Error('Invalid clock minute')
  }
  const hour = (hourValue % 12) + (period === 'pm' ? 12 : 0)
  return `${String(hour).padStart(2, '0')}:${String(minuteValue).padStart(2, '0')}`
}

export function parseLocalDateTime(dateKey: string, timeKey: string): Date {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeKey)
  if (!dateMatch || !timeMatch) throw new Error('Invalid local session time')
  const year = Number(dateMatch[1])
  const month = Number(dateMatch[2])
  const day = Number(dateMatch[3])
  const hour = Number(timeMatch[1])
  const minute = Number(timeMatch[2])
  if (hour > 23 || minute > 59) throw new Error('Invalid local session time')
  const value = new Date(year, month - 1, day, hour, minute, 0, 0)
  if (value.getFullYear() !== year || value.getMonth() !== month - 1 || value.getDate() !== day || value.getHours() !== hour || value.getMinutes() !== minute) {
    throw new Error('Invalid local session time')
  }
  return value
}

export function localSessionTimeToUtc(dateKey: string, timeKey: string): string {
  return parseLocalDateTime(dateKey, timeKey).toISOString()
}

export function utcToLocalSessionTime(utcValue: string): LocalDateTimeParts {
  const value = new Date(utcValue)
  if (!Number.isFinite(value.getTime())) throw new Error('Invalid UTC session time')
  return {
    date: `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`,
    time: `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`,
  }
}

export function sessionEffectiveDate(session: LocalSessionTime): Date {
  if (session.postponedUntil) {
    const postponed = new Date(session.postponedUntil)
    if (!Number.isFinite(postponed.getTime())) throw new Error('Invalid postponed session time')
    return postponed
  }
  return parseLocalDateTime(session.scheduledDate, session.scheduledTime)
}

export function formatWindowsTaskSchedule(value: Date): { date: string; time: string } {
  if (!Number.isFinite(value.getTime())) throw new Error('Invalid scheduled task time')
  return {
    date: `${String(value.getMonth() + 1).padStart(2, '0')}/${String(value.getDate()).padStart(2, '0')}/${value.getFullYear()}`,
    time: `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`,
  }
}
