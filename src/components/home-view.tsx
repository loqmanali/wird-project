import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Flame,
  MapPin,
  Play,
  Sparkles,
  Target,
  TimerReset,
  TrendingUp,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SpiritualCard } from '@/components/spiritual-card'
import { SmartSummaryCard } from '@/components/smart-summary-card'
import { toArabicDigits } from '@/components/ornaments'
import { useSpiritualMessage } from '@/hooks/use-spiritual-message'
import { getSurah } from '@/lib/quran-data'
import type { ApplySuggestionInput, ReadingPlan, ReadingSession, ReminderStatus, SmartSuggestion, SmartSummary, Statistics } from '@/lib/wird-types'

function sessionTime(session: ReadingSession): number {
  if (session.postponedUntil) return new Date(session.postponedUntil).getTime()
  const [year, month, day] = session.scheduledDate.split('-').map(Number)
  const [hour, minute] = session.scheduledTime.split(':').map(Number)
  return new Date(year, month - 1, day, hour, minute).getTime()
}

function countdown(milliseconds: number): string {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  return [hours, minutes, rest]
    .map((part) => toArabicDigits(String(part).padStart(2, '0')))
    .join(':')
}

export function HomeView({
  plan,
  sessions,
  reminderStatus,
  statistics,
  onRead,
  onStart,
  smartSummary,
  smartSuggestion,
  onApplySuggestion,
  onSnoozeSuggestion,
  onDismissSuggestion,
}: {
  plan: ReadingPlan
  sessions: ReadingSession[]
  reminderStatus: ReminderStatus
  statistics: Statistics | null
  onRead: () => void
  onStart: (sessionId: number) => Promise<ReadingSession | null>
  smartSummary: SmartSummary | null
  smartSuggestion: SmartSuggestion | null
  onApplySuggestion: (input: ApplySuggestionInput) => Promise<void>
  onSnoozeSuggestion: (id: number) => Promise<void>
  onDismissSuggestion: (id: number) => Promise<void>
}) {
  const [now, setNow] = useState(Date.now())
  const [starting, setStarting] = useState(false)
  const [ritualCountdown, setRitualCountdown] = useState<number | null>(null)
  const spiritualMessage = useSpiritualMessage('app_open')
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const session = useMemo(
    () =>
      sessions.find((item) => item.status === 'in_progress') ??
      sessions.find((item) => item.status === 'paused') ??
      reminderStatus.dueSession ??
      reminderStatus.nextSession ??
      sessions.find((item) => item.status === 'scheduled') ??
      null,
    [reminderStatus, sessions],
  )
  const due = Boolean(session && sessionTime(session) <= now)
  const progress = Math.min(100, Math.max(0, (plan.progress.currentGlobalAyah / 6236) * 100))
  const surah = getSurah(plan.progress.currentSurah)
  const weeklyTrend = statistics?.weeklyTrend ?? []
  const weeklyMinutes = weeklyTrend.reduce((sum, day) => sum + day.minutes, 0)
  const activeWeekDays = weeklyTrend.filter((day) => day.minutes > 0).length
  const maxDayMinutes = Math.max(1, ...weeklyTrend.map((day) => day.minutes))
  const dailyTarget = Math.max(1, plan.times.reduce((sum, time) => sum + time.durationMinutes, 0))
  const todayMinutes = weeklyTrend.at(-1)?.minutes ?? 0
  const targetProgress = Math.min(100, (todayMinutes / dailyTarget) * 100)

  async function start() {
    if (!session || starting) return
    setStarting(true)
    try {
      if (session.status === 'scheduled') {
        for (const count of [3, 2, 1]) {
          setRitualCountdown(count)
          await new Promise((resolve) => window.setTimeout(resolve, 520))
        }
        setRitualCountdown(null)
      }
      await onStart(session.id)
    } finally {
      setRitualCountdown(null)
      setStarting(false)
    }
  }

  return (
    <div className="home-view">
      {ritualCountdown && (
        <div className="reading-ritual" aria-live="assertive">
          <img src="./icon-with-background.svg" alt="" />
          <span>استعن بالله وابدأ</span>
          <strong>{toArabicDigits(ritualCountdown)}</strong>
        </div>
      )}
      <section className="home-hero">
        <div className="home-hero-copy">
          <span className="home-eyebrow"><Sparkles /> رحلة هادئة مع كتاب الله</span>
          <h1>وِردك اليوم،<br /><em>خطوة أقرب.</em></h1>
          <p>عد إلى موضعك بهدوء، واقرأ دون تشتيت. كل جلسة صغيرة تصنع أثرًا مستمرًا.</p>
          <div className="home-hero-actions">
            {session && (
              <Button size="lg" disabled={starting} onClick={() => void start()}>
                <Play /> {starting ? 'جارٍ تجهيز الجلسة…' : ['in_progress', 'paused'].includes(session.status) ? 'استكمال الجلسة' : due ? 'ابدأ وردك الآن' : 'ابدأ مبكرًا'}
              </Button>
            )}
            <Button size="lg" variant="ghost" onClick={onRead}>
              فتح المصحف <ArrowLeft />
            </Button>
          </div>
        </div>

        <div className="home-session-orbit">
          <div className="home-orbit-ring" aria-hidden="true" />
          <div className="home-session-card">
            <span className="home-session-icon"><CalendarClock /></span>
            <small>{session?.status === 'paused' ? 'جلسة متوقفة مؤقتًا' : session?.status === 'in_progress' ? 'جلسة محفوظة' : due ? 'حان وقت وردك' : 'الجلسة القادمة'}</small>
            <strong dir="ltr">
              {session
                ? ['in_progress', 'paused'].includes(session.status)
                  ? 'جاهزة للاستكمال'
                  : due
                    ? `+ ${countdown(now - sessionTime(session))}`
                    : countdown(sessionTime(session) - now)
                : 'لا موعد اليوم'}
            </strong>
            {session && (
              <div className="home-session-details">
                <div>
                  <small>الموعد</small>
                  <b>{session.postponedUntil ? 'موعد مؤجّل' : session.scheduledTime}</b>
                </div>
                <div>
                  <small>المدة</small>
                  <b>{toArabicDigits(session.durationMinutes)} دقيقة</b>
                </div>
                <div>
                  <small>موضع القراءة</small>
                  <b>صفحة {toArabicDigits(plan.progress.currentPage)}</b>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="home-dashboard">
        <article className="home-progress-card">
          <div className="home-card-heading">
            <span><BookOpen /></span>
            <div><small>تقدم الختمة</small><strong>{toArabicDigits(progress.toFixed(1))}٪</strong></div>
          </div>
          <div className="home-progress-track"><i style={{ width: `${progress}%` }} /></div>
          <p>سورة {surah?.name ?? 'الفاتحة'} · الآية {toArabicDigits(plan.progress.currentAyah)} · الصفحة {toArabicDigits(plan.progress.currentPage)}</p>
        </article>

        <article className="home-mini-stat">
          <span><Flame /></span>
          <div><strong>{toArabicDigits(statistics?.readingDays ?? 0)}</strong><small>أيام قراءة</small></div>
        </article>
        <article className="home-mini-stat">
          <span><MapPin /></span>
          <div><strong>{toArabicDigits(statistics?.approximatePages ?? 0)}</strong><small>صفحات مقروءة</small></div>
        </article>
      </section>

      <section className="home-insights">
        <article className="home-week-card">
          <header>
            <div>
              <span className="home-section-icon"><TrendingUp /></span>
              <div>
                <small>نشاط آخر 7 أيام</small>
                <h2>إيقاع قراءتك الأسبوعي</h2>
              </div>
            </div>
            <strong>{toArabicDigits(weeklyMinutes)} <small>دقيقة</small></strong>
          </header>
          <div className="home-week-bars" aria-label="دقائق القراءة خلال آخر سبعة أيام">
            {weeklyTrend.map((day) => {
              const label = new Intl.DateTimeFormat('ar-u-nu-latn', { weekday: 'short' })
                .format(new Date(`${day.date}T12:00:00`))
              return (
                <div className="home-week-day" key={day.date}>
                  <span><i style={{ height: `${Math.max(5, (day.minutes / maxDayMinutes) * 100)}%` }} /></span>
                  <b>{toArabicDigits(day.minutes)}</b>
                  <small>{label}</small>
                </div>
              )
            })}
          </div>
        </article>

        <aside className="home-today-card">
          <div className="home-today-head">
            <span className="home-section-icon"><Target /></span>
            <div><small>هدف اليوم</small><strong>{toArabicDigits(todayMinutes)} / {toArabicDigits(dailyTarget)} دقيقة</strong></div>
          </div>
          <div className="home-target-ring" style={{ '--target-progress': `${targetProgress * 3.6}deg` } as React.CSSProperties}>
            <div><strong>{toArabicDigits(Math.round(targetProgress))}%</strong><small>مكتمل</small></div>
          </div>
          <p>{targetProgress >= 100 ? 'أتممت هدف اليوم، بارك الله في وقتك.' : `بقي ${toArabicDigits(Math.max(0, dailyTarget - todayMinutes))} دقيقة لإتمام هدفك.`}</p>
        </aside>
      </section>

      <section className="home-summary-strip">
        <div><CheckCircle2 /><span><small>جلسات مكتملة</small><strong>{toArabicDigits(statistics?.completedSessions ?? 0)}</strong></span></div>
        <div><TimerReset /><span><small>متوسط الجلسة</small><strong>{toArabicDigits(statistics?.completedSessions ? Math.round(statistics.totalMinutes / statistics.completedSessions) : 0)} دقيقة</strong></span></div>
        <div><Flame /><span><small>أيام نشطة هذا الأسبوع</small><strong>{toArabicDigits(activeWeekDays)} من 7</strong></span></div>
        <div><MapPin /><span><small>موضع المتابعة</small><strong>صفحة {toArabicDigits(plan.progress.currentPage)}</strong></span></div>
      </section>

      {smartSummary && smartSummary.scheduledSessions > 0 && (
        <SmartSummaryCard summary={smartSummary} suggestion={smartSuggestion} plan={plan} onApply={onApplySuggestion} onSnooze={onSnoozeSuggestion} onDismiss={onDismissSuggestion} />
      )}

      {spiritualMessage && <SpiritualCard message={spiritualMessage} className="home-spiritual-card" />}
    </div>
  )
}
