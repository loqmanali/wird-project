import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Clock3, LogOut, MoreVertical, Pause } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toArabicDigits } from '@/components/ornaments'

export function FocusSessionBar({ sessionNumber, startTime, duration, page, timeLabel, overtime, suspended, progress, onLeave, onPause, onComplete, early }: {
  sessionNumber: number
  startTime: string
  duration: number
  page?: number
  timeLabel: string
  overtime: boolean
  suspended: boolean
  progress: number
  onLeave: () => void
  onPause: () => void
  onComplete: () => void
  early: boolean
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const barRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (menuOpen) setExpanded(true)
  }, [menuOpen])

  useEffect(() => {
    if (!expanded) return
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (event.target instanceof Node && !barRef.current?.contains(event.target)) {
        setExpanded(false)
        setMenuOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeOnOutsidePress, true)
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress, true)
  }, [expanded])

  return (
    <div
      ref={barRef}
      className={expanded || menuOpen ? 'focus-session-bar is-expanded' : 'focus-session-bar'}
      role="region"
      aria-label="بيانات جلسة الورد"
    >
      <div className="focus-session-identity">
        <strong>جلسة الورد {toArabicDigits(sessionNumber)}</strong>
        <span>البداية {startTime} · {toArabicDigits(duration)} دقيقة{page ? ` · الصفحة ${toArabicDigits(page)}` : ''}</span>
      </div>
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={expanded ? 'طي تفاصيل الجلسة' : 'عرض تفاصيل الجلسة'}
        onClick={() => setExpanded((current) => !current)}
        className={suspended ? 'focus-timer is-suspended' : overtime ? 'focus-timer is-overtime' : 'focus-timer'}
      >
        <span className="focus-timer-ring" style={{ '--session-progress': `${progress * 360}deg` } as React.CSSProperties}>
          <Clock3 aria-hidden="true" />
        </span>
        <span>{suspended ? 'الوقت متوقف' : overtime ? 'وقت إضافي' : 'المتبقي'}</span>
        <b dir="ltr" aria-live="polite">{timeLabel}</b>
      </button>
      <div className="focus-session-actions">
        <Button variant="secondary" size="sm" onClick={onPause}><Pause />إيقاف مؤقت</Button>
        <Button size="sm" onClick={onComplete}><CheckCircle2 />{early ? 'إنهاء مبكرًا' : 'إنهاء الجلسة'}</Button>
        <div className="focus-options">
          <Button title="خيارات الجلسة" variant="ghost" size="icon-sm" onClick={() => setMenuOpen((open) => !open)}><MoreVertical /></Button>
          {menuOpen && (
            <div className="focus-options-menu">
              <button onClick={() => { onLeave(); setMenuOpen(false) }}><LogOut />حفظ والخروج</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
