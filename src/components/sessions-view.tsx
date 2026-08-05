import { useMemo, useState } from 'react'
import { CalendarDays, CheckCircle2, Clock3, History, PauseCircle, Play, Settings2, TimerReset } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PostponeSessionDialog } from '@/components/postpone-session-dialog'
import { toArabicDigits } from '@/components/ornaments'
import { cn } from '@/lib/utils'
import type { ReadingSession, ReminderStatus } from '@/lib/wird-types'

type SessionFilter = 'today' | 'upcoming' | 'history' | 'all'

function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function sessionDate(session: ReadingSession): Date {
  if (session.postponedUntil) return new Date(session.postponedUntil)
  const [year, month, day] = session.scheduledDate.split('-').map(Number)
  const [hour, minute] = session.scheduledTime.split(':').map(Number)
  return new Date(year, month - 1, day, hour, minute)
}

function sessionDayLabel(session: ReadingSession) {
  const value = sessionDate(session)
  if (localDateKey(value) === localDateKey()) return 'اليوم'
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  if (localDateKey(value) === localDateKey(tomorrow)) return 'غدًا'
  return new Intl.DateTimeFormat('ar-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'short' }).format(value)
}

function sessionClock(session: ReadingSession) {
  return new Intl.DateTimeFormat('ar-u-nu-latn', { hour: 'numeric', minute: '2-digit', hour12: true }).format(sessionDate(session))
}

const statusCopy: Record<ReadingSession['status'], { label: string; className: string }> = {
  scheduled: { label: 'مجدولة', className: 'is-scheduled' },
  in_progress: { label: 'قيد القراءة', className: 'is-active' },
  paused: { label: 'متوقفة مؤقتًا', className: 'is-paused' },
  completed: { label: 'مكتملة', className: 'is-completed' },
  ended_early: { label: 'انتهت مبكرًا', className: 'is-early' },
  skipped: { label: 'فائتة', className: 'is-skipped' },
}

export function SessionsView({
  sessions,
  history,
  activeSession,
  reminderStatus,
  onStart,
  onPostpone,
  onOpenReader,
  onManagePlan,
}: {
  sessions: ReadingSession[]
  history: ReadingSession[]
  activeSession: ReadingSession | null
  reminderStatus: ReminderStatus
  onStart: (sessionId: number) => Promise<ReadingSession | null>
  onPostpone: (sessionId: number, until: string) => Promise<void>
  onOpenReader: () => void
  onManagePlan: () => void
}) {
  const [filter, setFilter] = useState<SessionFilter>('today')
  const [startingId, setStartingId] = useState<number | null>(null)
  const [postponingSession, setPostponingSession] = useState<ReadingSession | null>(null)
  const [customPostpone, setCustomPostpone] = useState('')
  const today = localDateKey()

  const ordered = useMemo(
    () => {
      const byId = new Map([...history, ...sessions].map((session) => [session.id, session]))
      return [...byId.values()].sort((first, second) => sessionDate(first).getTime() - sessionDate(second).getTime())
    },
    [history, sessions],
  )
  const visible = ordered.filter((session) => {
    if (filter === 'all') return true
    if (filter === 'today') return session.scheduledDate === today || localDateKey(sessionDate(session)) === today
    if (filter === 'upcoming') return ['scheduled', 'in_progress', 'paused'].includes(session.status)
    return ['completed', 'ended_early', 'skipped'].includes(session.status)
  })
  const todaySessions = ordered.filter((session) => session.scheduledDate === today || localDateKey(sessionDate(session)) === today)
  const completedToday = todaySessions.filter((session) => session.status === 'completed').length
  const remainingToday = todaySessions.filter((session) => ['scheduled', 'in_progress', 'paused'].includes(session.status)).length
  const activeMinutes = Math.floor(todaySessions.reduce((total, session) => total + session.activeSeconds, 0) / 60)
  const highlighted = activeSession ?? reminderStatus.dueSession ?? reminderStatus.nextSession

  async function start(session: ReadingSession) {
    setStartingId(session.id)
    try {
      const result = await onStart(session.id)
      if (result) onOpenReader()
    } finally {
      setStartingId(null)
    }
  }

  return (
    <div className="sessions-view page-container max-w-6xl py-7">
      <header className="sessions-page-header">
        <span><CalendarDays /></span>
        <div>
          <h2>الجلسات</h2>
          <p>تابع جلسات وردك ومواعيد القراءة من مكان واحد</p>
        </div>
        <Button className="sessions-manage-button" onClick={onManagePlan}><Settings2 />إدارة خطة الورد</Button>
      </header>

      <section className="sessions-summary-grid" aria-label="ملخص جلسات اليوم">
        <article><CalendarDays /><span>جلسات اليوم</span><strong>{toArabicDigits(todaySessions.length)}</strong></article>
        <article><CheckCircle2 /><span>المكتملة</span><strong>{toArabicDigits(completedToday)}</strong></article>
        <article><TimerReset /><span>المتبقية</span><strong>{toArabicDigits(remainingToday)}</strong></article>
        <article><Clock3 /><span>وقت القراءة</span><strong>{toArabicDigits(activeMinutes)} <small>دقيقة</small></strong></article>
      </section>

      {highlighted && (
        <section className="sessions-highlight-card">
          <div className="sessions-highlight-time"><Clock3 /><strong>{sessionClock(highlighted)}</strong><span>{sessionDayLabel(highlighted)}</span></div>
          <div className="sessions-highlight-copy">
            <span>{activeSession ? 'الجلسة الحالية' : reminderStatus.dueSession?.id === highlighted.id ? 'حان موعد الجلسة' : 'الجلسة القادمة'}</span>
            <h3>جلسة الورد {toArabicDigits(highlighted.sessionOrder ?? 1)}</h3>
            <p>{toArabicDigits(highlighted.durationMinutes)} دقيقة · تبدأ من الصفحة {toArabicDigits(highlighted.endPage ?? highlighted.startPage ?? 1)}</p>
          </div>
          <div className="sessions-highlight-actions">
            <Button disabled={startingId === highlighted.id} onClick={() => void start(highlighted)}><Play />{activeSession ? 'العودة للجلسة' : 'ابدأ القراءة'}</Button>
            {highlighted.status === 'scheduled' && <Button variant="outline" onClick={() => setPostponingSession(highlighted)}><TimerReset />تأجيل</Button>}
          </div>
        </section>
      )}

      <div className="sessions-list-toolbar">
        <div>
          <h3>سجل الجلسات</h3>
          <span>{toArabicDigits(visible.length)} جلسة</span>
        </div>
        <div className="sessions-filters" role="tablist" aria-label="تصفية الجلسات">
          {([
            ['today', 'اليوم'],
            ['upcoming', 'القادمة'],
            ['history', 'السابقة'],
            ['all', 'الكل'],
          ] as Array<[SessionFilter, string]>).map(([id, label]) => (
            <button key={id} type="button" className={filter === id ? 'is-active' : ''} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
      </div>

      <section className="sessions-list">
        {visible.length === 0 ? (
          <div className="sessions-empty"><History /><h3>لا توجد جلسات في هذا القسم</h3><p>ستظهر الجلسات هنا عند إنشائها ضمن خطة الورد.</p></div>
        ) : visible.map((session) => {
          const status = statusCopy[session.status]
          const page = session.endPage ?? session.startPage
          return (
            <article key={session.id} className={cn('session-list-card', status.className)}>
              <div className="session-list-date"><strong>{sessionClock(session)}</strong><span>{sessionDayLabel(session)}</span></div>
              <div className="session-list-main">
                <div><h4>جلسة الورد {toArabicDigits(session.sessionOrder ?? 1)}</h4><span className={cn('session-status-badge', status.className)}>{status.label}</span></div>
                <p>{toArabicDigits(session.durationMinutes)} دقيقة{page ? ` · الصفحة ${toArabicDigits(page)}` : ''}{session.activeSeconds > 0 ? ` · قرأت ${toArabicDigits(Math.floor(session.activeSeconds / 60))} دقيقة` : ''}</p>
              </div>
              <div className="session-list-actions">
                {['scheduled', 'in_progress', 'paused'].includes(session.status) && <Button size="sm" variant={session.status === 'scheduled' ? 'outline' : 'default'} disabled={startingId === session.id} onClick={() => void start(session)}>{session.status === 'scheduled' ? <Play /> : <PauseCircle />}{session.status === 'scheduled' ? 'ابدأ' : 'استكمال'}</Button>}
                {session.status === 'scheduled' && <Button size="sm" variant="ghost" onClick={() => setPostponingSession(session)}>تأجيل</Button>}
              </div>
            </article>
          )
        })}
      </section>

      <PostponeSessionDialog
        open={Boolean(postponingSession)}
        customTime={customPostpone}
        onCustomTimeChange={setCustomPostpone}
        onClose={() => { setPostponingSession(null); setCustomPostpone('') }}
        onPostpone={async (until) => {
          if (!postponingSession) return
          await onPostpone(postponingSession.id, until)
          setPostponingSession(null)
          setCustomPostpone('')
        }}
      />
    </div>
  )
}
