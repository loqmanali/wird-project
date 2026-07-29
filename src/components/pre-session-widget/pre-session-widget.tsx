import { useEffect, useMemo, useState } from 'react'
import { BookOpen, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { toArabicDigits } from '@/components/ornaments'
import { SESSION_REMINDERS } from '@/data/session-reminders'
import type { PreSessionWidgetData } from '@/lib/wird-types'
import { WidgetCountdown } from './widget-countdown'
import { WidgetPostponeMenu } from './widget-postpone-menu'

export function PreSessionWidget() {
  const [data, setData] = useState<PreSessionWidgetData | null>(null)
  const [remaining, setRemaining] = useState(60)
  const [postponing, setPostponing] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void window.wird?.preSession?.getData()
      .then((result) => {
        setData(result)
        document.documentElement.classList.toggle('dark', result.theme === 'dark')
      })
      .catch((error) => toast.error('تعذر تحميل التذكير', { description: String(error) }))
  }, [])

  useEffect(() => {
    if (!data) return
    const update = () => {
      const difference = new Date(data.scheduledAt).getTime() - Date.now()
      setRemaining(Math.max(0, Math.ceil(difference / 1000)))
    }
    update()
    const interval = window.setInterval(update, 250)
    return () => window.clearInterval(interval)
  }, [data])

  const reminder = useMemo(
    () => SESSION_REMINDERS[data?.reminderIndex ?? 0] ?? SESSION_REMINDERS[0],
    [data?.reminderIndex],
  )

  if (!data) return <main className="pre-widget pre-widget-loading">جارٍ تجهيز تذكير الورد…</main>

  async function openSession() {
    setBusy(true)
    try {
      await window.wird?.preSession?.openSession()
    } catch (error) {
      setBusy(false)
      toast.error('تعذر فتح الجلسة', { description: String(error) })
    }
  }

  async function postpone(until: string) {
    setBusy(true)
    try {
      await window.wird?.preSession?.postpone(until)
      const time = new Intl.DateTimeFormat('ar-u-nu-latn', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(until))
      toast.success(`تم تأجيل الجلسة إلى ${time}`)
    } catch (error) {
      setBusy(false)
      toast.error('تعذر تأجيل الجلسة', { description: String(error) })
    }
  }

  return (
    <main className="pre-widget" dir="rtl">
      <button
        type="button"
        className="pre-widget-close"
        aria-label="إغلاق التذكير"
        onClick={() => void window.wird?.preSession?.dismiss()}
      >
        <X />
      </button>
      <header className="pre-widget-brand">
        <span><BookOpen /></span>
        <div><strong>وِرد</strong><small>تذكير لطيف</small></div>
      </header>

      {postponing ? (
        <WidgetPostponeMenu onPostpone={postpone} onCancel={() => setPostponing(false)} />
      ) : (
        <>
          <p className="pre-widget-message">
            {remaining > 0
              ? 'استعد لوردك، بقيت دقيقة واحدة على موعد الجلسة'
              : 'حان الآن وقت وردك'}
          </p>
          <blockquote>{reminder.text}</blockquote>
          <div className="pre-widget-details">
            <span>الجلسة {toArabicDigits(data.sessionOrder)}</span>
            <span>الساعة {data.scheduledTime}</span>
            <span>{toArabicDigits(data.durationMinutes)} دقيقة</span>
            <WidgetCountdown remainingSeconds={remaining} />
          </div>
          <div className="pre-widget-actions">
            <Button disabled={busy} onClick={() => void openSession()}>
              {remaining > 0 ? 'فتح الجلسة' : 'ابدأ الآن'}
            </Button>
            <Button disabled={busy} variant="outline" onClick={() => setPostponing(true)}>
              تأجيل
            </Button>
          </div>
        </>
      )}
    </main>
  )
}
