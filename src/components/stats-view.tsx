import { BookMarked, CalendarCheck, Clock3, Layers, MapPin, TrendingUp, XCircle } from 'lucide-react'
import { OrnamentDivider, toArabicDigits } from '@/components/ornaments'
import type { Statistics } from '@/lib/wird-types'

function Card({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: number | string
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="text-2xl font-bold text-foreground">
        {typeof value === 'number' ? toArabicDigits(value) : value}
      </div>
      <div className="mt-1 text-sm text-muted-foreground">{label}</div>
    </div>
  )
}

export function StatsView({ statistics }: { statistics: Statistics | null }) {
  const stats = statistics ?? {
    completedSessions: 0,
    incompleteSessions: 0,
    totalMinutes: 0,
    readingDays: 0,
    ayahsRead: 0,
    approximatePages: 0,
    lastPosition: null,
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <TrendingUp className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-foreground">الإحصائيات</h2>
          <p className="text-sm text-muted-foreground">ملخص قراءتك المحفوظة</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Card icon={<Layers />} label="الجلسات المكتملة" value={stats.completedSessions} />
        <Card icon={<XCircle />} label="الجلسات غير المكتملة" value={stats.incompleteSessions} />
        <Card icon={<Clock3 />} label="دقائق القراءة" value={stats.totalMinutes} />
        <Card icon={<CalendarCheck />} label="أيام القراءة" value={stats.readingDays} />
        <Card icon={<BookMarked />} label="الآيات المقروءة" value={stats.ayahsRead} />
        <Card icon={<MapPin />} label="الصفحات تقريبًا" value={stats.approximatePages} />
      </div>

      <OrnamentDivider className="my-8" />

      <div className="rounded-2xl border border-border bg-card p-6">
        <h3 className="mb-2 font-semibold text-foreground">آخر موضع</h3>
        {stats.lastPosition ? (
          <p className="text-muted-foreground">
            سورة {stats.lastPosition.surahName} — الآية{' '}
            {toArabicDigits(stats.lastPosition.ayahNumber)} — الصفحة{' '}
            {toArabicDigits(stats.lastPosition.page)}
          </p>
        ) : (
          <p className="text-muted-foreground">لم تبدأ القراءة بعد.</p>
        )}
      </div>
    </div>
  )
}
