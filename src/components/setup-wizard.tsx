import { useMemo, useState } from 'react'
import { BookOpen, CalendarDays, Check, Clock, FileText, ListOrdered } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { OrnamentDivider, StarMark, toArabicDigits } from '@/components/ornaments'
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

function SessionTimePicker({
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
    <div>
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
      <p className="mt-1 text-xs text-muted-foreground">
        الموعد: {toArabicDigits(displayHour)}:{toArabicDigits(String(storedMinute).padStart(2, '0'))} {period === 'pm' ? 'مساءً' : 'صباحًا'}
      </p>
    </div>
  )
}

export function SetupWizard({
  onSave,
  initial,
}: {
  onSave: (plan: PlanInput) => void | Promise<void>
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

  return (
    <main className="pattern-bg min-h-screen bg-background px-4 py-8">
      <div className="page-container max-w-3xl">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <BookOpen className="h-7 w-7" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-2xl font-bold text-foreground">إعداد خطة الورد</h1>
            <StarMark className="text-gold" />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            اختر نقطة البداية ومواعيد جلساتك اليومية
          </p>
        </div>

        <div className="mb-5 grid grid-cols-5 gap-1" aria-label="خطوات إعداد الخطة">
          {['الجلسات', 'البداية', 'المواعيد', 'التكرار', 'الحفظ'].map((label, index) => (
            <div key={label} className="text-center text-xs text-muted-foreground">
              <span className="mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground">{toArabicDigits(index + 1)}</span>
              <span className="hidden sm:block">{label}</span>
            </div>
          ))}
        </div>
        <div className="elevated-panel space-y-7 rounded-3xl border border-border bg-card p-5 sm:p-7">
          <section>
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-foreground">
              <ListOrdered className="h-5 w-5 text-primary" />
              عدد الجلسات اليومية
            </h2>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setCount(count)}
                  className={cn(
                    'h-11 rounded-lg border font-semibold transition',
                    sessionsPerDay === count
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-input bg-background text-foreground hover:border-primary/50',
                  )}
                >
                  {toArabicDigits(count)}
                </button>
              ))}
            </div>
          </section>

          <OrnamentDivider />

          <section>
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-foreground">
              <FileText className="h-5 w-5 text-primary" />
              نقطة البداية
            </h2>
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
                    'rounded-xl border px-3 py-3 text-sm font-medium transition',
                    startType === option.id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-input bg-background text-muted-foreground',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {startType === 'page' && (
              <label className="mt-4 block">
                <span className="mb-2 block text-sm text-muted-foreground">رقم الصفحة</span>
                <input
                  className={inputClass}
                  type="number"
                  min={1}
                  max={TOTAL_PAGES}
                  value={startPage}
                  onChange={(event) => setStartPage(Number(event.target.value))}
                />
              </label>
            )}

            {startType === 'ayah' && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label>
                  <span className="mb-2 block text-sm text-muted-foreground">السورة</span>
                  <select
                    className={inputClass}
                    value={startSurah}
                    onChange={(event) => {
                      setStartSurah(Number(event.target.value))
                      setStartAyah(1)
                    }}
                  >
                    {SURAHS.map((surah) => (
                      <option key={surah.number} value={surah.number}>
                        {surah.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="mb-2 block text-sm text-muted-foreground">الآية</span>
                  <input
                    className={inputClass}
                    type="number"
                    min={1}
                    max={maxAyah}
                    value={startAyah}
                    onChange={(event) => setStartAyah(Number(event.target.value))}
                  />
                </label>
              </div>
            )}
          </section>

          <OrnamentDivider />

          <section>
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-foreground">
              <Clock className="h-5 w-5 text-primary" />
              مواعيد الجلسات ومدتها
            </h2>
            <div className="space-y-3">
              {visibleTimes.map((time, index) => (
                <div key={time.sessionOrder} className="setup-session-grid grid grid-cols-[auto_1fr_1fr] items-end gap-3 rounded-xl border border-border bg-background/45 p-3">
                  <span className="setup-session-number pb-3 text-sm font-semibold text-primary">
                    الجلسة {toArabicDigits(index + 1)}
                  </span>
                  <label>
                    <span className="mb-1 block text-xs text-muted-foreground">وقت البدء</span>
                    <SessionTimePicker
                      value={time.startTime}
                      onChange={(startTime) => updateTime(index, { startTime })}
                    />
                  </label>
                  <label>
                    <span className="mb-1 block text-xs text-muted-foreground">المدة بالدقائق</span>
                    <select
                      className={inputClass}
                      value={time.durationMinutes}
                      onChange={(event) => {
                        const value = Number(event.target.value)
                        updateTime(index, { durationMinutes: value === -1 ? 25 : value })
                      }}
                    >
                      {durationOptions.map((duration) => (
                        <option key={duration} value={duration}>
                          {toArabicDigits(duration)} دقيقة
                        </option>
                      ))}
                      {!durationOptions.includes(time.durationMinutes) && (
                        <option value={time.durationMinutes}>
                          {toArabicDigits(time.durationMinutes)} دقيقة
                        </option>
                      )}
                      <option value={-1}>مدة مخصصة</option>
                    </select>
                    {!durationOptions.includes(time.durationMinutes) && (
                      <input
                        className={`${inputClass} mt-2`}
                        type="number"
                        min={1}
                        max={360}
                        aria-label="المدة المخصصة بالدقائق"
                        value={time.durationMinutes}
                        onChange={(event) =>
                          updateTime(index, { durationMinutes: Number(event.target.value) })
                        }
                      />
                    )}
                  </label>
                </div>
              ))}
            </div>
          </section>

          <OrnamentDivider />

          <section>
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-foreground">
              <CalendarDays className="h-5 w-5 text-primary" />
              أيام التكرار
            </h2>
            <div className="mb-3 flex gap-2">
              <Button
                type="button"
                variant={repeatMode === 'daily' ? 'default' : 'outline'}
                onClick={() => setRepeatMode('daily')}
              >
                كل أيام الأسبوع
              </Button>
              <Button
                type="button"
                variant={repeatMode === 'custom' ? 'default' : 'outline'}
                onClick={() => setRepeatMode('custom')}
              >
                أيام محددة
              </Button>
            </div>
            {repeatMode === 'custom' && (
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((day, index) => {
                  const selected = repeatDays.includes(index)
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setRepeatDays((days) =>
                          selected ? days.filter((value) => value !== index) : [...days, index],
                        )
                      }
                      className={cn(
                        'rounded-lg border px-3 py-2 text-sm',
                        selected
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-input text-muted-foreground',
                      )}
                    >
                      {selected && <Check className="ml-1 inline h-3.5 w-3.5" />}
                      {day}
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-gold/30 bg-gold/5 p-4">
            <h2 className="font-semibold text-foreground">ملخص الخطة</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {toArabicDigits(sessionsPerDay)} جلسة يوميًا، تبدأ من{' '}
              {startType === 'quran' ? 'بداية القرآن' : startType === 'page' ? `الصفحة ${toArabicDigits(startPage)}` : `سورة ${getSurah(startSurah)?.name}، الآية ${toArabicDigits(startAyah)}`}.
            </p>
          </section>
          {formError && <p role="alert" className="text-sm font-medium text-destructive">{formError}</p>}
          <Button
            size="lg"
            className="h-12 w-full text-base font-semibold"
            onClick={() => void submit()}
            disabled={saving || (repeatMode === 'custom' && repeatDays.length === 0)}
          >
            <Check className="h-5 w-5" />
            {saving ? 'جارٍ الحفظ...' : 'حفظ الخطة'}
          </Button>
        </div>
      </div>
    </main>
  )
}
