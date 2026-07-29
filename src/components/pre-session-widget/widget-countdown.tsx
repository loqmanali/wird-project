import { Clock3 } from 'lucide-react'
import { toArabicDigits } from '@/components/ornaments'

export function WidgetCountdown({ remainingSeconds }: { remainingSeconds: number }) {
  const minutes = Math.floor(remainingSeconds / 60)
  const seconds = remainingSeconds % 60
  const value = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  return (
    <div className="pre-widget-countdown" aria-label={`المتبقي ${value}`}>
      <Clock3 aria-hidden="true" />
      <b dir="ltr">{toArabicDigits(value)}</b>
    </div>
  )
}
