import { useMemo, useState } from 'react'
import { CalendarDays, Check, Clock, FileText, ListOrdered, Timer, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StarMark, toArabicDigits } from '@/components/ornaments'
import { SURAHS, getSurah, TOTAL_PAGES } from '@/lib/quran-data'
import {
  WEEKDAYS,
  type PlanInput,
  type ReadingPlan,
  type RepeatMode,
  type StartType,
} from '@/lib/wird-types'
import { cn } from '@/lib/utils'

const defaultTimes = ['06:00', '13:00', '17:00', '20:00', '22:00']
const durationOptions = [10, 15, 20, 30, 45, 60]
const inputClass =
  'h-11 w-full rounded-lg border border-input bg-background px-3 text-foreground outline-none transition focus:border-primary focus:ring-3 focus:ring-primary/20'

function getSessionTimeLabel(value: string) {
  const [storedHour = 0, storedMinute = 0] = value.split(':').map(Number)
  const displayHour = storedHour % 12 || 12
  const periodLabel = storedHour >= 12 ? 'مساءً' : 'صباحًا'
  return `${toArabicDigits(displayHour)}:${toArabicDigits(String(storedMinute).padStart(2, '0'))} ${periodLabel}`
}

export function SessionTimePicker({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const [storedHour = 0, storedMinute = 0] = value.split(':').map(Number)
  const period = storedHour >= 12 ? 'pm' : 'am'
  const displayHour = storedHour % 12 || 12
  const update = (hour: number, minute: number, nextPeriod: 'am' | 'pm') => {
    const hour24 = (hour % 12) + (nextPeriod === 'pm' ? 12 : 0)
    onChange(`${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`)
  }

  return (
    <div className="grid grid-cols-[1fr_1fr_1.15fr] gap-2" dir="ltr">
      <select
        className={inputClass}
        aria-label="الساعة"
        value={displayHour}
        onChange={(event) => update(Number(event.target.value), storedMinute, period)}
      >
        {Array.from({ length: 12 }, (_, index) => index + 1).map((hour) => (
          <option key={hour} value={hour}>{toArabicDigits(hour)}</option>
        ))}
      </select>
      <select
        className={inputClass}
        aria-label="الدقيقة"
        value={storedMinute}
        onChange={(event) => update(displayHour, Number(event.target.value), period)}
      >
        {Array.from({ length: 60 }, (_, minute) => (
          <option key={minute} value={minute}>{toArabicDigits(String(minute).padStart(2, '0'))}</option>
        ))}
      </select>
      <select
        className={inputClass}
        aria-label="صباحًا أو مساءً"
        value={period}
        onChange={(event) => update(displayHour, storedMinute, event.target.value as 'am' | 'pm')}
      >
        <option value="am">صباحًا</option>
        <option value="pm">مساءً</option>
      </select>
    </div>
  )
}

export function SetupWizard({
  onSave,
  onCancel,
  initial,
}: {
  onSave: (plan: PlanInput) => void | Promise<void>
  onCancel?: () => void
  initial?: ReadingPlan | null
}) {
  const [startType, setStartType] = useState<StartType>(initial?.startType ?? 'quran')
  const [startPage, setStartPage] = useState(initial?.startPage ?? 1)
  const [startSurah, setStartSurah] = useState(initial?.startSurah ?? 1)
  const [startAyah, setStartAyah] = useState(initial?.startAyah ?? 1)
  const [sessionsPerDay, setSessionsPerDay] = useState(initial?.sessionsPerDay ?? 1)
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(initial?.repeatMode ?? 'daily')
  const [repeatDays, setRepeatDays] = useState<number[]>(
    initial?.repeatDays ?? [0, 1, 2, 3, 4, 5, 6],
  )
  const [times, setTimes] = useState(
    initial?.times ??
      defaultTimes.slice(0, sessionsPerDay).map((startTime, index) => ({
        sessionOrder: index + 1,
        startTime,
        durationMinutes: 20,
      })),
  )
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const maxAyah = getSurah(startSurah)?.ayahCount ?? 1
  const visibleTimes = useMemo(
    () =>
      Array.from({ length: sessionsPerDay }, (_, index) =>
        times[index] ?? {
          sessionOrder: index + 1,
          startTime: defaultTimes[index],
          durationMinutes: 20,
        },
      ),
    [sessionsPerDay, times],
  )

  function setCount(count: number) {
    setSessionsPerDay(count)
    setTimes(
      Array.from({ length: count }, (_, index) =>
        times[index] ?? {
          sessionOrder: index + 1,
          startTime: defaultTimes[index],
          durationMinutes: 20,
        },
      ),
    )
  }

  function updateTime(index: number, change: Partial<(typeof visibleTimes)[number]>) {
    setTimes(visibleTimes.map((time, timeIndex) => (timeIndex === index ? { ...time, ...change } : time)))
  }

  async function submit() {
    if (repeatMode === 'custom' && repeatDays.length === 0) {
      setFormError('اختر يومًا واحدًا على الأقل للتكرار.')
      return
    }
    const invalidTime = visibleTimes.find((time) => !time.startTime || time.durationMinutes < 1)
    if (invalidTime) {
      setFormError('تحقق من وقت ومدة كل جلسة.')
      return
    }
    setFormError(null)
    setSaving(true)
    try {
      await onSave({
        startType,
        startPage,
        startSurah,
        startAyah,
        sessionsPerDay,
        repeatMode,
        repeatDays: repeatMode === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : repeatDays,
        times: visibleTimes,
      })
    } finally {
      setSaving(false)
    }
  }

  const startLabel = startType === 'quran'
    ? 'بداية القرآن'
    : startType === 'page'
      ? `الصفحة ${toArabicDigits(startPage)}`
      : `${getSurah(startSurah)?.name}، الآية ${toArabicDigits(startAyah)}`

  return (
    <main className="pattern-bg min-h-screen bg-background px-3 py-4 sm:px-6 sm:py-6">
      <div className="page-container max-w-6xl">
        <header className="relative overflow-hidden rounded-[2rem] border border-primary/20 bg-primary px-5 py-6 text-primary-foreground shadow-[0_18px_50px_rgba(0,70,45,.18)] sm:px-8 sm:py-7">
          <span aria-hidden="true" className="absolute -left-16 -top-24 h-64 w-64 rounded-full border border-white/10" />
          <span aria-hidden="true" className="absolute -bottom-24 right-1/3 h-52 w-52 rounded-full bg-white/5 blur-2xl" />
          <button
            type="button"
            onClick={onCancel ?? (() => window.close())}
            className="absolute left-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/60"
            aria-label="إلغاء وإغلاق"
            title="إلغاء وإغلاق"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="relative flex flex-col items-center gap-4 text-center sm:flex-row sm:text-right">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 shadow-inner">
              <img className="h-16 w-16" src="./icon-logo-white-gold.svg" alt="وِرد" />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-center gap-2 text-xs font-medium text-gold sm:justify-start">
                <StarMark />
                خطتك اليومية مع القرآن الكريم
              </div>
              <h1 className="text-2xl font-bold sm:text-3xl">{initial ? 'تعديل خطة الورد' : 'إعداد خطة الورد'}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-primary-foreground/75">
                رتّب جلساتك بالطريقة التي تناسب يومك، وحدد موضع البداية ثم راجع الملخص قبل الحفظ.
              </p>
            </div>
          </div>

          <div className="relative mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="أجزاء إعداد الخطة">
            {['عدد الجلسات', 'نقطة البداية', 'المواعيد', 'أيام التكرار'].map((label, index) => (
              <div key={label} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.07] px-3 py-2.5 text-xs font-medium">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gold font-bold text-primary">
                  {toArabicDigits(index + 1)}
                </span>
                {label}
              </div>
            ))}
          </div>
        </header>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="space-y-5">
            <section className="elevated-panel rounded-3xl border border-border bg-card p-5 sm:p-6">
              <div className="mb-5 flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><ListOrdered className="h-5 w-5" /></span>
                <div>
                  <h2 className="font-bold text-foreground">عدد الجلسات اليومية</h2>
                  <p className="mt-1 text-xs leading-6 text-muted-foreground">اختر عدد المرات التي تريد تخصيصها للقراءة خلال اليوم.</p>
                </div>
              </div>
              <div className="grid grid-cols-5 gap-2 sm:gap-3">
                {[1, 2, 3, 4, 5].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setCount(count)}
                    className={cn(
                      'flex h-12 items-center justify-center rounded-xl border text-base font-bold transition',
                      sessionsPerDay === count
                        ? 'border-primary bg-primary text-primary-foreground shadow-md shadow-primary/15'
                        : 'border-input bg-background text-foreground hover:border-primary/50 hover:bg-primary/5',
                    )}
                  >
                    {toArabicDigits(count)}
                  </button>
                ))}
              </div>
            </section>

            <section className="elevated-panel rounded-3xl border border-border bg-card p-5 sm:p-6">
              <div className="mb-5 flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><FileText className="h-5 w-5" /></span>
                <div>
                  <h2 className="font-bold text-foreground">نقطة البداية</h2>
                  <p className="mt-1 text-xs leading-6 text-muted-foreground">حدّد الموضع الذي ستبدأ منه رحلتك في المصحف.</p>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  { id: 'quran' as const, label: 'بداية القرآن' },
                  { id: 'page' as const, label: 'صفحة محددة' },
                  { id: 'ayah' as const, label: 'سورة وآية' },
                ].map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setStartType(option.id)}
                    className={cn(
                      'rounded-xl border px-3 py-3.5 text-sm font-medium transition',
                      startType === option.id
                        ? 'border-primary bg-primary/10 text-primary shadow-sm'
                        : 'border-input bg-background text-muted-foreground hover:border-primary/30',
                    )}
                  >
                    {startType === option.id && <Check className="ml-1 inline h-4 w-4" />}
                    {option.label}
                  </button>
                ))}
              </div>

              {startType === 'page' && (
                <label className="mt-4 block rounded-xl border border-border/70 bg-background/60 p-3">
                  <span className="mb-2 block text-xs font-medium text-muted-foreground">رقم الصفحة</span>
                  <input className={inputClass} type="number" min={1} max={TOTAL_PAGES} value={startPage} onChange={(event) => setStartPage(Number(event.target.value))} />
                </label>
              )}

              {startType === 'ayah' && (
                <div className="mt-4 grid gap-3 rounded-xl border border-border/70 bg-background/60 p-3 sm:grid-cols-2">
                  <label>
                    <span className="mb-2 block text-xs font-medium text-muted-foreground">السورة</span>
                    <select className={inputClass} value={startSurah} onChange={(event) => { setStartSurah(Number(event.target.value)); setStartAyah(1) }}>
                      {SURAHS.map((surah) => <option key={surah.number} value={surah.number}>{surah.name}</option>)}
                    </select>
                  </label>
                  <label>
                    <span className="mb-2 block text-xs font-medium text-muted-foreground">الآية</span>
                    <input className={inputClass} type="number" min={1} max={maxAyah} value={startAyah} onChange={(event) => setStartAyah(Number(event.target.value))} />
                  </label>
                </div>
              )}
            </section>

            <section className="elevated-panel rounded-3xl border border-border bg-card p-5 sm:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Clock className="h-5 w-5" /></span>
                  <div>
                    <h2 className="font-bold text-foreground">مواعيد الجلسات ومدتها</h2>
                    <p className="mt-1 text-xs leading-6 text-muted-foreground">اختر وقتًا ومدة مستقلة لكل جلسة.</p>
                  </div>
                </div>
                <span className="rounded-full border border-primary/15 bg-primary/5 px-3 py-1 text-xs font-medium text-primary">
                  {toArabicDigits(sessionsPerDay)} {sessionsPerDay === 1 ? 'جلسة يوميًا' : 'جلسات يوميًا'}
                </span>
              </div>
              <div className="space-y-4">
                {visibleTimes.map((time, index) => (
                  <div key={time.sessionOrder} className="setup-session-card relative overflow-hidden rounded-2xl border border-border bg-background/55 p-4 transition duration-200 hover:border-primary/25 sm:p-5">
                    <span aria-hidden="true" className="absolute inset-y-0 right-0 w-1 bg-primary/80" />
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary font-bold text-primary-foreground shadow-sm">{toArabicDigits(index + 1)}</span>
                        <div><h3 className="text-sm font-bold text-foreground">الجلسة {toArabicDigits(index + 1)}</h3><p className="mt-0.5 text-xs text-muted-foreground">موعد قراءة ضمن خطتك اليومية</p></div>
                      </div>
                      <div className="flex items-center gap-2 rounded-xl border border-primary/15 bg-primary/5 px-3 py-2 text-primary"><Clock className="h-4 w-4" /><span className="text-sm font-semibold" dir="rtl">{getSessionTimeLabel(time.startTime)}</span></div>
                    </div>
                    <div className="setup-session-fields grid gap-3 sm:grid-cols-[1.55fr_.85fr]">
                      <label className="rounded-xl border border-border/70 bg-card/70 p-3">
                        <span className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Clock className="h-3.5 w-3.5 text-primary" />وقت البدء</span>
                        <SessionTimePicker value={time.startTime} onChange={(startTime) => updateTime(index, { startTime })} />
                      </label>
                      <label className="rounded-xl border border-border/70 bg-card/70 p-3">
                        <span className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Timer className="h-3.5 w-3.5 text-primary" />مدة الجلسة</span>
                        <select className={inputClass} value={time.durationMinutes} onChange={(event) => { const value = Number(event.target.value); updateTime(index, { durationMinutes: value === -1 ? 25 : value }) }}>
                          {durationOptions.map((duration) => <option key={duration} value={duration}>{toArabicDigits(duration)} دقيقة</option>)}
                          {!durationOptions.includes(time.durationMinutes) && <option value={time.durationMinutes}>{toArabicDigits(time.durationMinutes)} دقيقة</option>}
                          <option value={-1}>مدة مخصصة</option>
                        </select>
                        {!durationOptions.includes(time.durationMinutes) && <input className={`${inputClass} mt-2`} type="number" min={1} max={360} aria-label="المدة المخصصة بالدقائق" value={time.durationMinutes} onChange={(event) => updateTime(index, { durationMinutes: Number(event.target.value) })} />}
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="elevated-panel rounded-3xl border border-border bg-card p-5 sm:p-6">
              <div className="mb-5 flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><CalendarDays className="h-5 w-5" /></span>
                <div><h2 className="font-bold text-foreground">أيام التكرار</h2><p className="mt-1 text-xs leading-6 text-muted-foreground">اجعل الخطة يومية أو خصص أيامًا محددة.</p></div>
              </div>
              <div className="mb-4 grid gap-2 sm:grid-cols-2">
                <Button type="button" className="h-11" variant={repeatMode === 'daily' ? 'default' : 'outline'} onClick={() => setRepeatMode('daily')}>كل أيام الأسبوع</Button>
                <Button type="button" className="h-11" variant={repeatMode === 'custom' ? 'default' : 'outline'} onClick={() => setRepeatMode('custom')}>أيام محددة</Button>
              </div>
              {repeatMode === 'custom' && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {WEEKDAYS.map((day, index) => {
                    const selected = repeatDays.includes(index)
                    return <button key={day} type="button" onClick={() => setRepeatDays((days) => selected ? days.filter((value) => value !== index) : [...days, index])} className={cn('rounded-xl border px-3 py-2.5 text-sm transition', selected ? 'border-primary bg-primary/10 text-primary' : 'border-input bg-background text-muted-foreground')}>{selected && <Check className="ml-1 inline h-3.5 w-3.5" />}{day}</button>
                  })}
                </div>
              )}
            </section>
          </div>

          <aside className="rounded-3xl border border-gold/30 bg-card p-5 shadow-[0_12px_35px_rgba(35,43,39,.07)] lg:sticky lg:top-6">
            <div className="mb-4 flex items-center gap-2"><StarMark className="text-gold" /><h2 className="font-bold text-foreground">ملخص خطتك</h2></div>
            <div className="space-y-3 text-sm">
              <div className="rounded-xl bg-muted/60 p-3"><span className="block text-xs text-muted-foreground">نقطة البداية</span><strong className="mt-1 block text-foreground">{startLabel}</strong></div>
              <div className="rounded-xl bg-muted/60 p-3"><span className="block text-xs text-muted-foreground">التكرار</span><strong className="mt-1 block text-foreground">{repeatMode === 'daily' ? 'كل أيام الأسبوع' : `${toArabicDigits(repeatDays.length)} أيام محددة`}</strong></div>
              <div className="rounded-xl border border-border/70 p-3">
                <span className="mb-2 block text-xs text-muted-foreground">الجلسات اليومية</span>
                <div className="space-y-2">
                  {visibleTimes.map((time, index) => (
                    <div key={time.sessionOrder} className="flex items-center justify-between gap-2 text-xs"><span className="font-medium text-foreground">الجلسة {toArabicDigits(index + 1)}</span><span className="text-primary">{getSessionTimeLabel(time.startTime)} · {toArabicDigits(time.durationMinutes)} د</span></div>
                  ))}
                </div>
              </div>
            </div>

            {formError && <p role="alert" className="mt-4 rounded-xl bg-destructive/10 p-3 text-xs font-medium text-destructive">{formError}</p>}
            <div className="mt-5 space-y-2">
              <Button size="lg" className="h-12 w-full text-sm font-semibold" onClick={() => void submit()} disabled={saving || (repeatMode === 'custom' && repeatDays.length === 0)}><Check className="h-5 w-5" />{saving ? 'جارٍ الحفظ...' : initial ? 'حفظ التعديلات' : 'حفظ الخطة'}</Button>
              <Button type="button" size="lg" variant="outline" className="h-11 w-full" onClick={onCancel ?? (() => window.close())} disabled={saving}><X className="h-4 w-4" />إلغاء وإغلاق</Button>
            </div>
            <p className="mt-3 text-center text-[11px] leading-5 text-muted-foreground">لن تُحفظ أي تغييرات عند الإغلاق.</p>
          </aside>
        </div>
      </div>
    </main>
  )
}
