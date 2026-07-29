import {
  BookMarked,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  Flame,
  MapPin,
  Target,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react'
import { toArabicDigits } from '@/components/ornaments'
import { SpiritualCard } from '@/components/spiritual-card'
import { useSpiritualMessage } from '@/hooks/use-spiritual-message'
import type { Statistics } from '@/lib/wird-types'

function MetricCard({
  icon,
  label,
  value,
  note,
}: {
  icon: React.ReactNode
  label: string
  value: number | string
  note: string
}) {
  return (
    <article className="stats-metric">
      <span>{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{typeof value === 'number' ? toArabicDigits(value) : value}</strong>
        <p>{note}</p>
      </div>
    </article>
  )
}

export function StatsView({ statistics }: { statistics: Statistics | null }) {
  const spiritualMessage = useSpiritualMessage('weekly_summary')
  const stats = statistics ?? {
    completedSessions: 0,
    incompleteSessions: 0,
    totalMinutes: 0,
    readingDays: 0,
    ayahsRead: 0,
    approximatePages: 0,
    lastPosition: null,
    weeklyTrend: [],
  }
  const totalSessions = stats.completedSessions + stats.incompleteSessions
  const completionRate = totalSessions ? Math.round((stats.completedSessions / totalSessions) * 100) : 0
  const averageSession = stats.completedSessions ? Math.round(stats.totalMinutes / stats.completedSessions) : 0
  const maxMinutes = Math.max(1, ...stats.weeklyTrend.map((day) => day.minutes))
  const today = stats.weeklyTrend.at(-1)?.minutes ?? 0
  const yesterday = stats.weeklyTrend.at(-2)?.minutes ?? 0
  const comparison = yesterday ? Math.round(((today - yesterday) / yesterday) * 100) : today ? 100 : 0
  const activeThisWeek = stats.weeklyTrend.filter((day) => day.minutes > 0).length

  return (
    <div className="stats-view">
      <header className="stats-hero">
        <div>
          <span className="stats-eyebrow"><TrendingUp /> لوحة تقدمك</span>
          <h1>قراءتك بالأرقام،<br /><em>بصورة أوضح.</em></h1>
          <p>تابع انتظامك، قارن أداءك اليومي، واعرف أين وصلت في رحلتك مع القرآن.</p>
        </div>
        <div className="stats-score">
          <div className="stats-score-ring" style={{ '--score': `${completionRate * 3.6}deg` } as React.CSSProperties}>
            <span><strong>{toArabicDigits(completionRate)}%</strong><small>نسبة الإكمال</small></span>
          </div>
          <p>{completionRate >= 80 ? 'انتظام ممتاز، استمر على هذا الإيقاع.' : completionRate >= 50 ? 'تقدم جيد، حافظ على موعدك القادم.' : 'كل جلسة مكتملة ترفع انتظامك.'}</p>
        </div>
      </header>

      {stats.completedSessions === 0 && (
        <div className="stats-empty">
          <BookMarked />
          <div><strong>ابدأ أول جلسة لتظهر المقارنات</strong><p>سيتم بناء الرسوم تلقائيًا من جلساتك المكتملة.</p></div>
        </div>
      )}

      <section className="stats-metrics">
        <MetricCard icon={<CheckCircle2 />} label="الجلسات المكتملة" value={stats.completedSessions} note={`من أصل ${toArabicDigits(totalSessions)} جلسة`} />
        <MetricCard icon={<Clock3 />} label="إجمالي وقت القراءة" value={`${toArabicDigits(stats.totalMinutes)} دقيقة`} note={`متوسط ${toArabicDigits(averageSession)} دقيقة للجلسة`} />
        <MetricCard icon={<BookMarked />} label="الصفحات المقروءة" value={stats.approximatePages} note={`${toArabicDigits(stats.ayahsRead)} آية محفوظة في السجل`} />
        <MetricCard icon={<CalendarCheck />} label="أيام القراءة" value={stats.readingDays} note={`${toArabicDigits(activeThisWeek)} أيام نشطة هذا الأسبوع`} />
      </section>

      <section className="stats-analytics">
        <article className="stats-chart-card">
          <header>
            <div><small>مقارنة يومية</small><h2>دقائق القراءة خلال آخر 7 أيام</h2></div>
            <div className={comparison >= 0 ? 'is-positive' : 'is-negative'}>
              {comparison >= 0 ? <TrendingUp /> : <TrendingDown />}
              <strong>{comparison >= 0 ? '+' : ''}{toArabicDigits(comparison)}%</strong>
              <small>مقارنة بالأمس</small>
            </div>
          </header>
          <div className="stats-bars">
            {stats.weeklyTrend.map((day) => {
              const dayName = new Intl.DateTimeFormat('ar-u-nu-latn', { weekday: 'short' })
                .format(new Date(`${day.date}T12:00:00`))
              return (
                <div className="stats-bar-day" key={day.date}>
                  <b>{toArabicDigits(day.minutes)}</b>
                  <span><i style={{ height: `${Math.max(4, (day.minutes / maxMinutes) * 100)}%` }} /></span>
                  <small>{dayName}</small>
                </div>
              )
            })}
          </div>
          <footer>
            <span><i /> دقائق القراءة</span>
            <strong>إجمالي الأسبوع: {toArabicDigits(stats.weeklyTrend.reduce((sum, day) => sum + day.minutes, 0))} دقيقة</strong>
          </footer>
        </article>

        <aside className="stats-breakdown">
          <div className="stats-breakdown-head"><Target /><div><small>جودة الالتزام</small><h2>تفاصيل الجلسات</h2></div></div>
          <div className="stats-donut" style={{ '--score': `${completionRate * 3.6}deg` } as React.CSSProperties}>
            <span><strong>{toArabicDigits(stats.completedSessions)}</strong><small>مكتملة</small></span>
          </div>
          <div className="stats-legend">
            <p><span className="is-complete" /> مكتملة <b>{toArabicDigits(stats.completedSessions)}</b></p>
            <p><span className="is-missed" /> غير مكتملة <b>{toArabicDigits(stats.incompleteSessions)}</b></p>
          </div>
        </aside>
      </section>

      <section className="stats-details">
        <article>
          <span><MapPin /></span>
          <div><small>آخر موضع محفوظ</small>
            {stats.lastPosition
              ? <strong>سورة {stats.lastPosition.surahName} · الآية {toArabicDigits(stats.lastPosition.ayahNumber)} · الصفحة {toArabicDigits(stats.lastPosition.page)}</strong>
              : <strong>لم تبدأ القراءة بعد</strong>}
          </div>
        </article>
        <article>
          <span><Flame /></span>
          <div><small>أفضل مؤشر حالي</small><strong>{activeThisWeek >= 5 ? 'استمرارية قوية هذا الأسبوع' : `${toArabicDigits(activeThisWeek)} أيام قراءة من آخر 7 أيام`}</strong></div>
        </article>
        <article>
          <span><XCircle /></span>
          <div><small>فرصة التحسين</small><strong>{stats.incompleteSessions ? `لديك ${toArabicDigits(stats.incompleteSessions)} جلسة غير مكتملة` : 'جميع جلساتك مكتملة'}</strong></div>
        </article>
      </section>
      {spiritualMessage && <SpiritualCard message={spiritualMessage} className="stats-spiritual-card" />}
    </div>
  )
}
