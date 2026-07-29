import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BookOpen, CalendarClock, Flame, MapPin, Play, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toArabicDigits } from '@/components/ornaments'
import { getSurah } from '@/lib/quran-data'
import type { ReadingPlan, ReadingSession, ReminderStatus, Statistics } from '@/lib/wird-types'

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
}: {
  plan: ReadingPlan
  sessions: ReadingSession[]
  reminderStatus: ReminderStatus
  statistics: Statistics | null
  onRead: () => void
  onStart: (sessionId: number) => Promise<ReadingSession | null>
}) {
  const [now, setNow] = useState(Date.now())
  const [starting, setStarting] = useState(false)
  const [ritualCountdown, setRitualCountdown] = useState<number | null>(null)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const session = useMemo(
    () =>
      sessions.find((item) => item.status === 'in_progress') ??
      reminderStatus.dueSession ??
      reminderStatus.nextSession ??
      sessions.find((item) => item.status === 'scheduled') ??
      null,
    [reminderStatus, sessions],
  )
  const due = Boolean(session && sessionTime(session) <= now)
  const progress = Math.min(100, Math.max(0, (plan.progress.currentGlobalAyah / 6236) * 100))
  const surah = getSurah(plan.progress.currentSurah)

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
          <img src="./icon.webp" alt="" />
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
                <Play /> {starting ? 'جارٍ تجهيز الجلسة…' : session.status === 'in_progress' ? 'استكمال الجلسة' : due ? 'ابدأ وردك الآن' : 'ابدأ مبكرًا'}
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
            <small>{session?.status === 'in_progress' ? 'جلسة محفوظة' : due ? 'حان وقت وردك' : 'الجلسة القادمة'}</small>
            <strong dir="ltr">
              {session
                ? session.status === 'in_progress'
                  ? 'جاهزة للاستكمال'
                  : due
                    ? `+ ${countdown(now - sessionTime(session))}`
                    : countdown(sessionTime(session) - now)
                : 'لا موعد اليوم'}
            </strong>
            {session && <p>{toArabicDigits(session.durationMinutes)} دقيقة · الصفحة {toArabicDigits(plan.progress.currentPage)}</p>}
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

      <blockquote className="home-quote">
        <span>﴿</span>
        <p>وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا</p>
        <small>المزمل · 4</small>
        <span>﴾</span>
      </blockquote>
    </div>
  )
}
