import { useEffect, useState } from 'react'
import { BarChart3, Clock3, Lightbulb, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DialogPortal } from '@/components/dialog-portal'
import { toArabicDigits } from '@/components/ornaments'
import type { ApplySuggestionInput, ReadingPlan, SmartSuggestion, SmartSummary } from '@/lib/wird-types'

const periodLabels = {
  morning: 'الصباح',
  afternoon: 'الظهر',
  evening: 'المساء',
  night: 'الليل',
} as const

function minutesLabel(seconds: number): string {
  return `${toArabicDigits(Math.round(seconds / 60))} دقيقة`
}

function timeLabel(value: string): string {
  const [hour, minute] = value.split(':').map(Number)
  return new Intl.DateTimeFormat('ar-u-nu-latn', { hour: 'numeric', minute: '2-digit' })
    .format(new Date(2026, 0, 1, hour, minute))
}

function spokenTimeLabel(value: string): string {
  const [hour, minute] = value.split(':').map(Number)
  const hour12 = hour % 12 || 12
  return `${toArabicDigits(hour12)}:${toArabicDigits(String(minute).padStart(2, '0'))} ${hour < 12 ? 'صباحًا' : 'مساءً'}`
}

function evidenceMinutes(suggestion: SmartSuggestion): number | null {
  const value = Number(suggestion.evidence.medianActiveMinutes)
  return Number.isFinite(value) ? Math.round(value) : null
}

function suggestionCopy(suggestion: SmartSuggestion): string {
  const change = suggestion.suggestedChange
  if (change.type === 'change_session_time') {
    return `غالبًا تبدأ جلسة الساعة ${spokenTimeLabel(change.currentTime)} في وقت لاحق، وكان وقت البدء الفعلي قريبًا من الساعة ${spokenTimeLabel(change.suggestedTime)}. هل ترغب بنقل موعدها إلى هذا الوقت؟`
  }
  if (change.type === 'decrease_duration') {
    const medianMinutes = evidenceMinutes(suggestion)
    return `بلغ وسيط قراءتك${medianMinutes === null ? '' : ` ${toArabicDigits(medianMinutes)} دقيقة`} في جلسات الساعة ${spokenTimeLabel(change.startTime)}، بدلًا من المدة الحالية ${toArabicDigits(change.currentDuration)} دقيقة. هل ترغب بجعل مدة الجلسة ${toArabicDigits(change.suggestedDuration)} دقيقة؟`
  }
  if (change.type === 'increase_duration') {
    const medianMinutes = evidenceMinutes(suggestion)
    return `واصلت القراءة بعد انتهاء الوقت في معظم جلسات الساعة ${spokenTimeLabel(change.startTime)}، وكان وسيط قراءتك${medianMinutes === null ? '' : ` ${toArabicDigits(medianMinutes)} دقيقة`} بدلًا من المدة الحالية ${toArabicDigits(change.currentDuration)} دقيقة. هل ترغب بجعل مدة الجلسة ${toArabicDigits(change.suggestedDuration)} دقيقة؟`
  }
  if (change.type === 'reduce_daily_sessions') {
    return `يبدو أن جلسة محددة أكثر ملاءمة لأيامك الحالية. هل ترغب بتقليل الخطة من ${toArabicDigits(change.currentCount)} جلسات إلى ${toArabicDigits(change.suggestedCount)}؟`
  }
  return ''
}

export function SmartSummaryCard({ summary, suggestion, plan, onApply, onSnooze, onDismiss }: {
  summary: SmartSummary
  suggestion: SmartSuggestion | null
  plan: ReadingPlan
  onApply: (input: ApplySuggestionInput) => Promise<void>
  onSnooze: (id: number) => Promise<void>
  onDismiss: (id: number) => Promise<void>
}) {
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [applying, setApplying] = useState(false)
  const [startTime, setStartTime] = useState('')
  const [duration, setDuration] = useState(5)
  const [keepOrders, setKeepOrders] = useState<number[]>([])

  useEffect(() => {
    if (!suggestion) return
    const change = suggestion.suggestedChange
    if (change.type === 'change_session_time') setStartTime(change.suggestedTime)
    if (change.type === 'decrease_duration' || change.type === 'increase_duration') setDuration(change.suggestedDuration)
    if (change.type === 'reduce_daily_sessions') setKeepOrders(change.keepSessionOrders)
  }, [suggestion])

  async function apply() {
    if (!suggestion || applying) return
    const change = suggestion.suggestedChange
    const input: ApplySuggestionInput = { suggestionId: suggestion.id }
    if (change.type === 'change_session_time') input.startTime = startTime
    if (change.type === 'decrease_duration' || change.type === 'increase_duration') input.durationMinutes = duration
    if (change.type === 'reduce_daily_sessions') input.keepSessionOrders = keepOrders
    setApplying(true)
    try {
      await onApply(input)
      setConfirmOpen(false)
      setDetailsOpen(false)
    } catch (caught) {
      toast.error('تعذّر تطبيق الاقتراح', {
        description: caught instanceof Error ? caught.message : 'راجع القيم المختارة وحاول مجددًا.',
      })
    } finally {
      setApplying(false)
    }
  }

  return (
    <>
      <section className="smart-summary-card">
        <header>
          <span><BarChart3 /></span>
          <div><small>خلال آخر 14 يومًا</small><h2>ملخص وردك</h2></div>
        </header>
        <p>
          أكملت {toArabicDigits(summary.completedSessions)} من {toArabicDigits(summary.scheduledSessions)} جلسة،
          وقرأت فعليًا {minutesLabel(summary.totalActiveSeconds)}، وبلغ وسيط جلستك {minutesLabel(summary.medianCompletedSeconds)}.
        </p>
        {summary.bestPeriod && <small>كانت جلسات {periodLabels[summary.bestPeriod]} الأكثر انتظامًا خلال هذه الفترة.</small>}
        <Button variant="outline" size="sm" onClick={() => setDetailsOpen(true)}>عرض التفاصيل</Button>
      </section>

      {detailsOpen && (
        <DialogPortal>
          <div className="dialog-backdrop">
            <section className="session-dialog smart-summary-dialog" role="dialog" aria-modal="true" aria-labelledby="smart-summary-title">
              <Button className="smart-dialog-close" size="icon-sm" variant="ghost" aria-label="إغلاق" onClick={() => setDetailsOpen(false)}><X /></Button>
              <span className="smart-dialog-mark"><BarChart3 /></span>
              <h2 id="smart-summary-title">ملخص وردك</h2>
              <p>خلال آخر 14 يومًا</p>
              <div className="smart-summary-grid">
                <div><strong dir="ltr">{toArabicDigits(summary.completedSessions)} / {toArabicDigits(summary.scheduledSessions)}</strong><small>جلسات مكتملة</small></div>
                <div><strong>{toArabicDigits(Math.round(summary.completionRate * 100))}%</strong><small>نسبة الإكمال</small></div>
                <div><strong>{minutesLabel(summary.totalActiveSeconds)}</strong><small>وقت القراءة الفعلي</small></div>
                <div><strong>{minutesLabel(summary.medianCompletedSeconds)}</strong><small>وسيط الجلسة</small></div>
                <div><strong>{toArabicDigits(summary.postponedSessions)}</strong><small>جلسات مؤجلة</small></div>
                <div><strong>{toArabicDigits(summary.endedEarlySessions)}</strong><small>انتهت مبكرًا</small></div>
              </div>
              {suggestion ? (
                <article className="smart-suggestion-box">
                  <span><Lightbulb /></span>
                  <div><h3>اقتراح اختياري</h3><p>{suggestionCopy(suggestion)}</p></div>
                  <div className="smart-suggestion-actions">
                    <Button onClick={() => setConfirmOpen(true)}>تطبيق الاقتراح</Button>
                    <Button variant="outline" onClick={() => setConfirmOpen(true)}>تعديل قبل التطبيق</Button>
                    <Button variant="ghost" onClick={() => void onSnooze(suggestion.id)}>ذكرني لاحقًا</Button>
                    <Button variant="ghost" onClick={() => void onDismiss(suggestion.id)}>عدم اقتراح هذا لمدة 30 يومًا</Button>
                  </div>
                </article>
              ) : (
                <p className="smart-insufficient">{summary.insufficientDataMessage ?? 'لا يوجد اقتراح مناسب حاليًا.'}</p>
              )}
            </section>
          </div>
        </DialogPortal>
      )}

      {confirmOpen && suggestion && (
        <DialogPortal>
          <div className="dialog-backdrop">
            <section className="session-dialog smart-apply-dialog" role="dialog" aria-modal="true">
              <span className="smart-dialog-mark"><Clock3 /></span>
              <h2>تأكيد تعديل الخطة</h2>
              <p>{suggestionCopy(suggestion)}</p>
              {suggestion.suggestedChange.type === 'change_session_time' && (
                <label>الموعد الجديد<input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
              )}
              {(suggestion.suggestedChange.type === 'decrease_duration' || suggestion.suggestedChange.type === 'increase_duration') && (
                <label>المدة الجديدة<input type="number" min="5" max="60" step="5" value={duration} onChange={(event) => setDuration(Number(event.target.value))} /></label>
              )}
              {suggestion.suggestedChange.type === 'reduce_daily_sessions' && (
                <fieldset><legend>الجلسات التي ستبقى</legend>{plan.times.map((time) => (
                  <label key={time.sessionOrder}><input type="checkbox" checked={keepOrders.includes(time.sessionOrder)} onChange={() => setKeepOrders((current) => current.includes(time.sessionOrder) ? current.filter((order) => order !== time.sessionOrder) : [...current, time.sessionOrder])} />{timeLabel(time.startTime)}</label>
                ))}</fieldset>
              )}
              <div className="smart-confirm-actions">
                <Button variant="outline" onClick={() => setConfirmOpen(false)}>إلغاء</Button>
                <Button disabled={applying || (suggestion.suggestedChange.type === 'reduce_daily_sessions' && keepOrders.length !== suggestion.suggestedChange.suggestedCount)} onClick={() => void apply()}>{applying ? 'جارٍ التحديث…' : 'تأكيد وتطبيق'}</Button>
              </div>
            </section>
          </div>
        </DialogPortal>
      )}
    </>
  )
}
