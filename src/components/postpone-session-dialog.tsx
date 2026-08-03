import { useEffect, useRef, useState } from 'react'
import { Clock3, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogPortal } from '@/components/dialog-portal'
import { toArabicDigits } from '@/components/ornaments'

export function PostponeSessionDialog({
  open,
  customTime,
  onCustomTimeChange,
  onClose,
  onPostpone,
}: {
  open: boolean
  customTime: string
  onCustomTimeChange: (value: string) => void
  onClose: () => void
  onPostpone: (until: string) => Promise<void>
}) {
  const dialogRef = useRef<HTMLElement | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) {
      setSubmitting(false)
      return
    }

    dialogRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, open, submitting])

  if (!open) return null

  async function postpone(until: string) {
    if (submitting) return
    setSubmitting(true)
    try {
      await onPostpone(until)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DialogPortal>
    <div
      className="dialog-backdrop postpone-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose()
      }}
    >
      <section
        ref={dialogRef}
        className="session-dialog postpone-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="postpone-title"
        tabIndex={-1}
      >
        <Button
          className="postpone-dialog-close"
          size="icon-sm"
          variant="ghost"
          aria-label="إغلاق نافذة التأجيل"
          disabled={submitting}
          onClick={onClose}
        >
          <X />
        </Button>
        <Clock3 className="dialog-icon" aria-hidden="true" />
        <h2 id="postpone-title">تأجيل الجلسة</h2>
        <p>اختر مدة سريعة أو حدّد موعدًا مناسبًا للعودة إلى وردك.</p>

        <div className="postpone-dialog-options">
          {[10, 15, 30, 60].map((minutes) => (
            <Button
              key={minutes}
              variant="outline"
              disabled={submitting}
              onClick={() => void postpone(new Date(Date.now() + minutes * 60_000).toISOString())}
            >
              {toArabicDigits(minutes)} دقيقة
            </Button>
          ))}
        </div>

        <div className="postpone-dialog-custom">
          <input
            type="datetime-local"
            value={customTime}
            onChange={(event) => onCustomTimeChange(event.target.value)}
            aria-label="موعد التأجيل المخصص"
            disabled={submitting}
          />
          <Button
            disabled={!customTime || submitting}
            onClick={() => void postpone(new Date(customTime).toISOString())}
          >
            {submitting ? 'جارٍ التأجيل…' : 'اختيار الموعد'}
          </Button>
        </div>

        <div className="session-dialog-actions postpone-dialog-actions">
          <Button variant="ghost" disabled={submitting} onClick={onClose}>
            إلغاء والعودة إلى المصحف
          </Button>
        </div>
      </section>
    </div>
    </DialogPortal>
  )
}
