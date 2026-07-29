import { useState } from 'react'
import { CheckCircle2, Clock3, LogOut, MoreVertical, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toArabicDigits } from '@/components/ornaments'

export function FocusSessionBar({ sessionNumber, startTime, duration, page, timeLabel, overtime, progress, onLeave, onComplete, onAddTime }: {
  sessionNumber: number
  startTime: string
  duration: number
  page?: number
  timeLabel: string
  overtime: boolean
  progress: number
  onLeave: () => void
  onComplete: () => void
  onAddTime: () => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <div className="focus-session-bar" role="status" aria-label="بيانات جلسة الورد">
      <div className="focus-session-identity">
        <strong>جلسة الورد {toArabicDigits(sessionNumber)}</strong>
        <span>البداية {startTime} · {toArabicDigits(duration)} دقيقة{page ? ` · الصفحة ${toArabicDigits(page)}` : ''}</span>
      </div>
      <div className={overtime ? 'focus-timer is-overtime' : 'focus-timer'}>
        <span className="focus-timer-ring" style={{ '--session-progress': `${progress * 360}deg` } as React.CSSProperties}>
          <Clock3 aria-hidden="true" />
        </span>
        <span>{overtime ? 'وقت إضافي' : 'المتبقي'}</span>
        <b dir="ltr">{timeLabel}</b>
      </div>
      <div className="focus-session-actions">
        <Button size="sm" onClick={onComplete}><CheckCircle2 />إنهاء الجلسة</Button>
        <div className="focus-options">
          <Button title="خيارات الجلسة" variant="ghost" size="icon-sm" onClick={() => setMenuOpen((open) => !open)}><MoreVertical /></Button>
          {menuOpen && (
            <div className="focus-options-menu">
              <button onClick={() => { onAddTime(); setMenuOpen(false) }}><Plus />إضافة 5 دقائق</button>
              <button onClick={() => { onLeave(); setMenuOpen(false) }}><LogOut />حفظ والخروج</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
