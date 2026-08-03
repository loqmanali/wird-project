import { Button } from '@/components/ui/button'
import { DialogPortal } from '@/components/dialog-portal'

export function LeaveSessionDialog({ open, onReturn, onSaveAndLeave, onComplete, early }: {
  open: boolean
  onReturn: () => void
  onSaveAndLeave: () => void
  onComplete: () => void
  early: boolean
}) {
  if (!open) return null
  return (
    <DialogPortal>
      <div className="dialog-backdrop">
        <section className="session-dialog" role="dialog" aria-modal="true" aria-labelledby="leave-title">
          <h2 id="leave-title">هل تريد مغادرة جلسة الورد؟</h2>
          <p>سيبقى موضع قراءتك محفوظًا، ويمكنك استكمال الجلسة لاحقًا.</p>
          <div className="session-dialog-actions">
            <Button variant="outline" onClick={onReturn}>العودة للجلسة</Button>
            <Button variant="secondary" onClick={onSaveAndLeave}>حفظ والخروج</Button>
            <Button onClick={onComplete}>{early ? 'إنهاء مبكرًا' : 'إنهاء الجلسة'}</Button>
          </div>
        </section>
      </div>
    </DialogPortal>
  )
}
