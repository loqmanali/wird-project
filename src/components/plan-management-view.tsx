import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  Edit3,
  MapPin,
  PauseCircle,
  PlayCircle,
  Plus,
  Save,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DialogPortal } from '@/components/dialog-portal'
import { SessionTimePicker } from '@/components/setup-wizard'
import { toArabicDigits } from '@/components/ornaments'
import { WEEKDAYS, type SessionPlanInput, type SessionPlanItemInput, type SessionPlanSnapshot } from '@/lib/wird-types'

type DraftSession = SessionPlanItemInput & { key: string }

const fieldClass = 'h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15'

function formatTime(time: string) {
  const [hour, minute] = time.split(':').map(Number)
  return new Intl.DateTimeFormat('ar-u-nu-latn', {
    hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(2026, 0, 1, hour, minute))
}

function formatNext(value: string | null) {
  if (!value) return 'لا يوجد موعد أثناء الإيقاف'
  const date = new Date(value)
  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  const key = (item: Date) => `${item.getFullYear()}-${item.getMonth()}-${item.getDate()}`
  const day = key(date) === key(today) ? 'اليوم' : key(date) === key(tomorrow) ? 'غدًا' : new Intl.DateTimeFormat('ar', { weekday: 'long' }).format(date)
  return `${day}، ${formatTime(`${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`)}`
}

function repeatLabel(days: number[]) {
  if (days.length === 7) return 'كل الأيام'
  return days.map((day) => WEEKDAYS[day]).join('، ')
}

function nextDefaultName(sessions: DraftSession[]) {
  for (let index = 1; index <= 5; index += 1) {
    const candidate = `جلسة الورد ${index}`
    if (!sessions.some((session) => session.name === candidate)) return candidate
  }
  return `جلسة الورد ${sessions.length + 1}`
}

export function PlanManagementView({ snapshot, onBack, onSave }: {
  snapshot: SessionPlanSnapshot
  onBack: () => void
  onSave: (input: SessionPlanInput) => Promise<SessionPlanSnapshot | null>
}) {
  const [sessions, setSessions] = useState<DraftSession[]>([])
  const [editing, setEditing] = useState<DraftSession | null>(null)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [changeProgress, setChangeProgress] = useState(false)
  const [progressPage, setProgressPage] = useState(snapshot.progress.currentPage)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    setSessions(snapshot.sessions.map((session) => ({
      id: session.id,
      key: `stored-${session.id}`,
      name: session.name,
      startTime: session.startTime,
      durationMinutes: session.durationMinutes,
      repeatDays: session.repeatDays,
      isEnabled: session.isEnabled,
    })))
    setProgressPage(snapshot.progress.currentPage)
  }, [snapshot])

  const enabledCount = sessions.filter((session) => session.isEnabled).length
  const totalMinutes = sessions.filter((session) => session.isEnabled).reduce((sum, session) => sum + session.durationMinutes, 0)
  const dirty = useMemo(() => {
    const original = snapshot.sessions.map(({ id, name, startTime, durationMinutes, repeatDays, isEnabled }) => ({ id, name, startTime, durationMinutes, repeatDays, isEnabled }))
    const current = sessions.map(({ key: _key, ...session }) => session)
    return changeProgress || JSON.stringify(original) !== JSON.stringify(current)
  }, [changeProgress, sessions, snapshot.sessions])

  function openNew() {
    if (sessions.length >= 5) {
      toast.error('يمكنك إنشاء حتى 5 جلسات في خطة الورد.')
      return
    }
    setEditingKey(null)
    setEditing({
      key: `new-${crypto.randomUUID()}`,
      name: nextDefaultName(sessions),
      startTime: '20:00',
      durationMinutes: 20,
      repeatDays: [0, 1, 2, 3, 4, 5, 6],
      isEnabled: true,
    })
    setFormError(null)
  }

  function openEdit(session: DraftSession) {
    setEditingKey(session.key)
    setEditing({ ...session, repeatDays: [...session.repeatDays] })
    setFormError(null)
  }

  function acceptEditor() {
    if (!editing) return
    if (!editing.name.trim()) return setFormError('أدخل اسمًا واضحًا للجلسة.')
    if (editing.durationMinutes < 5 || editing.durationMinutes > 120) return setFormError('مدة الجلسة يجب أن تكون بين 5 و120 دقيقة.')
    if (editing.repeatDays.length === 0) return setFormError('اختر يومًا واحدًا على الأقل.')
    if (editingKey) setSessions((current) => current.map((session) => session.key === editingKey ? { ...editing, name: editing.name.trim() } : session))
    else setSessions((current) => [...current, { ...editing, name: editing.name.trim() }])
    setEditing(null)
    setEditingKey(null)
    setFormError(null)
  }

  function removeSession(key: string) {
    if (sessions.length === 1) {
      toast.error('يجب أن تحتوي خطة الورد على جلسة واحدة على الأقل.')
      return
    }
    setSessions((current) => current.filter((session) => session.key !== key))
  }

  function toggleSession(key: string) {
    const target = sessions.find((session) => session.key === key)
    if (target?.isEnabled && enabledCount === 1) {
      toast.error('يجب أن تبقى جلسة واحدة نشطة على الأقل.')
      return
    }
    setSessions((current) => current.map((session) => session.key === key ? { ...session, isEnabled: !session.isEnabled } : session))
  }

  async function save() {
    if (!dirty || saving) return
    setSaving(true)
    try {
      let progressGlobalAyah: number | undefined
      if (changeProgress) {
        const page = Math.max(1, Math.min(604, Math.round(progressPage)))
        const ayahs = await window.wird?.quran.getPage(page)
        if (!ayahs?.[0]) throw new Error('تعذر تحديد موضع المتابعة الجديد')
        progressGlobalAyah = ayahs[0].globalNumber
      }
      await onSave({
        sessions: sessions.map(({ key: _key, ...session }) => session),
        progressGlobalAyah,
      })
      setChangeProgress(false)
    } catch {
      // The shared hook shows the validated service error and keeps the draft intact.
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="plan-management-view page-container max-w-6xl py-7">
      <header className="subpage-header plan-management-header">
        <Button size="icon-sm" variant="ghost" onClick={onBack} aria-label="العودة إلى الجلسات"><ArrowRight /></Button>
        <span><CalendarDays /></span>
        <div><h2>إدارة خطة الورد</h2><p>عدّل جلساتك القادمة دون التأثير على سجل القراءة السابق.</p></div>
      </header>

      <section className="plan-progress-card">
        <span><MapPin /></span>
        <div><small>موضع المتابعة الحالي</small><h3>الصفحة {toArabicDigits(snapshot.progress.currentPage)}</h3><p>لن يتغير هذا الموضع إلا إذا اخترت تغييره صراحة.</p></div>
        <Button variant="outline" onClick={() => setChangeProgress((value) => !value)}>{changeProgress ? 'إلغاء التغيير' : 'تغيير الموضع'}</Button>
        {changeProgress && <label><span>الصفحة الجديدة</span><input className={fieldClass} type="number" min={1} max={604} value={progressPage} onChange={(event) => setProgressPage(Number(event.target.value))} /></label>}
      </section>

      <section className="plan-management-toolbar">
        <div><h3>الجلسات المتكررة</h3><p>{toArabicDigits(enabledCount)} نشطة · {toArabicDigits(totalMinutes)} دقيقة مخططة</p></div>
        <Button onClick={openNew} disabled={sessions.length >= 5}><Plus />إضافة جلسة</Button>
      </section>

      <section className="plan-session-grid">
        {sessions.map((session, index) => {
          const stored = session.id ? snapshot.sessions.find((item) => item.id === session.id) : null
          return (
            <article key={session.key} className={`plan-session-card ${session.isEnabled ? '' : 'is-disabled'}`}>
              <header><span>{toArabicDigits(index + 1)}</span><div><h3>{session.name}</h3><small>{session.isEnabled ? 'نشطة' : 'متوقفة مؤقتًا'}</small></div></header>
              <div className="plan-session-time"><Clock3 /><strong>{formatTime(session.startTime)}</strong><span>{toArabicDigits(session.durationMinutes)} دقيقة</span></div>
              <div className="plan-session-days"><CalendarDays /><span>{repeatLabel(session.repeatDays)}</span></div>
              <p className="plan-session-next">الموعد القادم: {session.isEnabled ? formatNext(stored?.nextOccurrence ?? null) : 'لا يوجد أثناء الإيقاف'}</p>
              <div className="plan-session-actions">
                <Button variant="outline" onClick={() => openEdit(session)}><Edit3 />تعديل</Button>
                <Button variant="ghost" onClick={() => toggleSession(session.key)}>{session.isEnabled ? <PauseCircle /> : <PlayCircle />}{session.isEnabled ? 'إيقاف' : 'إعادة تفعيل'}</Button>
                <Button className="plan-delete-button" variant="ghost" onClick={() => removeSession(session.key)} disabled={sessions.length === 1}><Trash2 />حذف</Button>
              </div>
            </article>
          )
        })}
      </section>

      <footer className="plan-save-bar">
        <div><strong>{dirty ? 'لديك تغييرات غير محفوظة' : 'الخطة محفوظة'}</strong><span>تُطبق التغييرات على المواعيد القادمة فقط.</span></div>
        <div><Button variant="outline" onClick={onBack}>إلغاء</Button><Button onClick={() => void save()} disabled={!dirty || saving}><Save />{saving ? 'جارٍ الحفظ…' : 'حفظ وإعادة الجدولة'}</Button></div>
      </footer>

      {editing && (
        <DialogPortal>
          <div className="dialog-backdrop plan-editor-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditing(null) }}>
            <section className="session-dialog plan-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="plan-editor-title">
              <Button className="plan-editor-close" size="icon-sm" variant="ghost" onClick={() => setEditing(null)} aria-label="إغلاق"><X /></Button>
              <div className="plan-editor-title"><span><Edit3 /></span><div><h2 id="plan-editor-title">{editingKey ? 'تعديل الجلسة' : 'إضافة جلسة جديدة'}</h2><p>سيُطبق التعديل على الجلسات القادمة فقط.</p></div></div>
              <div className="plan-editor-fields">
                <label><span>اسم الجلسة</span><input className={fieldClass} value={editing.name} maxLength={60} onChange={(event) => setEditing({ ...editing, name: event.target.value })} /></label>
                <label><span>وقت الجلسة</span><SessionTimePicker value={editing.startTime} onChange={(startTime) => setEditing({ ...editing, startTime })} /></label>
                <label><span><Timer />المدة بالدقائق</span><input className={fieldClass} type="number" min={5} max={120} step={5} value={editing.durationMinutes} onChange={(event) => setEditing({ ...editing, durationMinutes: Number(event.target.value) })} /></label>
                <fieldset><legend>أيام التكرار</legend><div className="plan-weekdays">{WEEKDAYS.map((day, index) => { const selected = editing.repeatDays.includes(index); return <button key={day} type="button" className={selected ? 'is-selected' : ''} onClick={() => setEditing({ ...editing, repeatDays: selected ? editing.repeatDays.filter((value) => value !== index) : [...editing.repeatDays, index].sort() })}>{selected && <Check />}{day}</button> })}</div></fieldset>
              </div>
              {formError && <p className="plan-form-error" role="alert">{formError}</p>}
              <div className="session-dialog-actions"><Button variant="outline" onClick={() => setEditing(null)}>إلغاء</Button><Button onClick={acceptEditor}><Check />اعتماد التعديل</Button></div>
            </section>
          </div>
        </DialogPortal>
      )}
    </div>
  )
}
