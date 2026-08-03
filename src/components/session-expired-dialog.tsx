import { Clock3 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogPortal } from '@/components/dialog-portal'

export function SessionExpiredDialog({ open, onContinue, onComplete }: {
  open: boolean
  onContinue: () => void
  onComplete: () => void
}) {
  if (!open) return null
  return (
    <DialogPortal>
      <div className="dialog-backdrop">
        <section className="session-dialog" role="dialog" aria-modal="true" aria-labelledby="expired-title">
          <Clock3 className="dialog-icon" />
          <h2 id="expired-title">انتهى الوقت المحدد للجلسة</h2>
          <p>لن تنتهي الجلسة تلقائيًا. يمكنك متابعة القراءة أو إنهاء الجلسة وحفظ موضعك.</p>
          <div className="session-dialog-actions">
            <Button variant="outline" onClick={onContinue}>متابعة القراءة</Button>
            <Button onClick={onComplete}>إنهاء وحفظ الموضع</Button>
          </div>
        </section>
      </div>
    </DialogPortal>
  )
}
