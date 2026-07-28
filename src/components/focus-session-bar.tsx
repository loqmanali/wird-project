import { CheckCircle2, Clock3, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toArabicDigits } from '@/components/ornaments'

export function FocusSessionBar({ sessionNumber, startTime, duration, page, timeLabel, overtime, onLeave, onComplete }: {
  sessionNumber: number
  startTime: string
  duration: number
  page?: number
  timeLabel: string
  overtime: boolean
  onLeave: () => void
  onComplete: () => void
}) {
  return (
    <div className="focus-session-bar" role="status" aria-label="بيانات جلسة الورد">
      <div className="focus-session-identity">
        <strong>جلسة الورد {toArabicDigits(sessionNumber)}</strong>
        <span>البداية {startTime} · {toArabicDigits(duration)} دقيقة{page ? ` · الصفحة ${toArabicDigits(page)}` : ''}</span>
      </div>
      <div className={overtime ? 'focus-timer is-overtime' : 'focus-timer'}>
        <Clock3 aria-hidden="true" />
        <span>{overtime ? 'وقت إضافي' : 'المتبقي'}</span>
        <b dir="ltr">{timeLabel}</b>
      </div>
      <div className="focus-session-actions">
        <Button variant="ghost" size="sm" onClick={onLeave}><LogOut />حفظ والخروج</Button>
        <Button size="sm" onClick={onComplete}><CheckCircle2 />إنهاء الجلسة</Button>
      </div>
    </div>
  )
}
