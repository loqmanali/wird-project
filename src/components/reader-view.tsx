import { useEffect, useMemo, useState } from 'react'
import {
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  LogOut,
  Timer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FocusSessionBar } from '@/components/focus-session-bar'
import { LeaveSessionDialog } from '@/components/leave-session-dialog'
import { SessionExpiredDialog } from '@/components/session-expired-dialog'
import { AyahMarker, OrnamentDivider, toArabicDigits } from '@/components/ornaments'
import type {
  QuranAyah,
  ReminderStatus,
  ReadingPlan,
  ReadingSession,
  WirdSettings,
} from '@/lib/wird-types'
import { cn } from '@/lib/utils'

function formatRemaining(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${toArabicDigits(String(minutes).padStart(2, '0'))}:${toArabicDigits(
    String(remainder).padStart(2, '0'),
  )}`
}

export function ReaderView({
  plan,
  sessions,
  activeSession,
  settings,
  reminderStatus,
  requestedSessionId,
  onStart,
  onPostpone,
  onSaveProgress,
  onComplete,
}: {
  plan: ReadingPlan
  sessions: ReadingSession[]
  activeSession: ReadingSession | null
  settings: WirdSettings
  reminderStatus: ReminderStatus
  requestedSessionId: number | null
  onStart: (sessionId: number) => Promise<ReadingSession | null>
  onPostpone: (sessionId: number, until: string) => Promise<void>
  onSaveProgress: (globalNumber: number) => Promise<void>
  onComplete: (globalNumber: number) => Promise<unknown>
}) {
  const [page, setPage] = useState(plan.progress.currentPage)
  const [ayahs, setAyahs] = useState<QuranAyah[]>([])
  const [selectedGlobal, setSelectedGlobal] = useState(
    activeSession?.endGlobalAyah ?? activeSession?.startGlobalAyah ?? plan.progress.currentGlobalAyah,
  )
  const [loading, setLoading] = useState(true)
  const [remaining, setRemaining] = useState(0)
  const [continueAfterTime, setContinueAfterTime] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [reachedEnd, setReachedEnd] = useState(false)
  const [showPostpone, setShowPostpone] = useState(false)
  const [customPostpone, setCustomPostpone] = useState('')
  const [leaveDialog, setLeaveDialog] = useState(false)
  const [expiredAcknowledged, setExpiredAcknowledged] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)

  const availableSession = useMemo(
    () => {
      const requested = sessions.find(
        (session) =>
          session.id === requestedSessionId &&
          (session.status === 'scheduled' || session.status === 'in_progress'),
      )
      if (requested) return requested
      const inProgress = sessions.find((session) => session.status === 'in_progress')
      if (inProgress) return inProgress
      if (reminderStatus.dueSession) return reminderStatus.dueSession
      if (reminderStatus.nextSession?.scheduledDate === sessions[0]?.scheduledDate) {
        return reminderStatus.nextSession
      }
      const scheduled = sessions.filter((session) => session.status === 'scheduled')
      const now = new Date()
      const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes(),
      ).padStart(2, '0')}`
      return (
        scheduled.find((session) => session.scheduledTime >= currentTime) ??
        scheduled[scheduled.length - 1]
      )
    },
    [reminderStatus, requestedSessionId, sessions],
  )

  useEffect(() => {
    if (!activeSession) return
    setPage(activeSession.endPage ?? activeSession.startPage ?? plan.progress.currentPage)
    setSelectedGlobal(
      activeSession.endGlobalAyah ??
        activeSession.startGlobalAyah ??
        plan.progress.currentGlobalAyah,
    )
  }, [activeSession, plan.progress.currentGlobalAyah, plan.progress.currentPage])

  useEffect(() => {
    let cancelled = false
    if (!window.wird) {
      setLoading(false)
      return
    }
    setLoading(true)
    window.wird.quran
      .getPage(page)
      .then((data) => {
        if (!cancelled) setAyahs(data)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [page])

  useEffect(() => {
    if (!activeSession?.startedAt) {
      setRemaining(0)
      return
    }
    const update = () => {
      const end =
        new Date(activeSession.startedAt!).getTime() + activeSession.durationMinutes * 60_000
      setRemaining(Math.max(0, Math.ceil((end - Date.now()) / 1000)))
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - end) / 1000)))
    }
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [activeSession])

  const timeExpired = Boolean(activeSession?.startedAt && remaining === 0)
  const selectedAyah = ayahs.find((ayah) => ayah.globalNumber === selectedGlobal)

  async function start() {
    if (!availableSession) return
    const session = await onStart(availableSession.id)
    if (session?.startPage) setPage(session.startPage)
    if (session?.startGlobalAyah) setSelectedGlobal(session.startGlobalAyah)
  }

  async function postponeMinutes(minutes: number) {
    if (!availableSession) return
    await onPostpone(availableSession.id, new Date(Date.now() + minutes * 60_000).toISOString())
    setShowPostpone(false)
  }

  async function postponeCustom() {
    if (!availableSession || !customPostpone) return
    await onPostpone(availableSession.id, new Date(customPostpone).toISOString())
    setShowPostpone(false)
  }

  async function complete() {
    const result = (await onComplete(selectedGlobal)) as
      | { reachedEnd?: boolean }
      | null
      | undefined
    setReachedEnd(Boolean(result?.reachedEnd))
    setConfirming(false)
  }

  useEffect(() => {
    if (!activeSession || !window.wird) return
    return window.wird.focus.onLeaveRequested(() => setLeaveDialog(true))
  }, [activeSession])

  useEffect(() => {
    if (!activeSession) {
      setLeaveDialog(false)
      setExpiredAcknowledged(false)
      setContinueAfterTime(false)
    }
  }, [activeSession])

  return (
    <div className={cn('reader-layout mx-auto max-w-3xl px-4 py-6', activeSession && 'focus-mode')}>
      {activeSession && (
        <FocusSessionBar
          sessionNumber={activeSession.sessionOrder ?? 1}
          startTime={activeSession.scheduledTime}
          duration={activeSession.durationMinutes}
          timeLabel={timeExpired ? `+ ${formatRemaining(elapsedSeconds)}` : formatRemaining(remaining)}
          overtime={timeExpired}
          onLeave={() => setLeaveDialog(true)}
          onComplete={() => setConfirming(true)}
        />
      )}
      <div className={cn('mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5', activeSession && 'hidden')}>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <BookOpenCheck className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-semibold text-foreground">جلسة الورد الحالية</h2>
            <p className="text-sm text-muted-foreground">
              الصفحة {toArabicDigits(page)}
              {availableSession && ` — ${toArabicDigits(availableSession.durationMinutes)} دقيقة`}
            </p>
          </div>
        </div>
        {activeSession && (
          <div className="flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-primary">
            <Timer className="h-4 w-4" />
            <span className="font-mono font-semibold">{formatRemaining(remaining)}</span>
          </div>
        )}
      </div>

      {!activeSession && (
        <div className="mb-5 rounded-2xl border border-primary/25 bg-card p-5 text-center">
          {availableSession?.status === 'in_progress' ? (
            <>
              <h3 className="font-semibold text-foreground">لديك جلسة غير مكتملة</h3>
              <Button className="mt-3" onClick={() => void start()}>
                استكمال الجلسة
              </Button>
            </>
          ) : reminderStatus.dueSession?.id === availableSession?.id ? (
            <>
              <h3 className="font-semibold text-foreground">حان وقت وردك</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                الساعة {availableSession?.scheduledTime} —{' '}
                {toArabicDigits(availableSession?.durationMinutes ?? 0)} دقيقة
              </p>
              <div className="mt-3 flex justify-center gap-2">
                <Button onClick={() => void start()}>ابدأ الآن</Button>
                <Button variant="outline" onClick={() => setShowPostpone(true)}>
                  تأجيل
                </Button>
              </div>
            </>
          ) : availableSession ? (
            <>
              <h3 className="font-semibold text-foreground">جلستك القادمة</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                الساعة {availableSession.scheduledTime} —{' '}
                {toArabicDigits(availableSession.durationMinutes)} دقيقة
              </p>
              {availableSession.postponedUntil && (
                <p className="mt-2 text-sm font-medium text-primary">
                  تم تأجيل الجلسة إلى{' '}
                  {new Date(availableSession.postponedUntil).toLocaleTimeString('ar', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              )}
              <div className="mt-3 flex justify-center gap-2">
                <Button onClick={() => void start()}>ابدأ مبكرًا</Button>
                <Button variant="outline" onClick={() => setShowPostpone(true)}>
                  تأجيل
                </Button>
              </div>
            </>
          ) : (
            <p className="font-medium text-muted-foreground">لا توجد جلسات مقررة اليوم</p>
          )}
        </div>
      )}

      {showPostpone && availableSession && (
        <div className="mb-5 rounded-2xl border border-gold/30 bg-gold/10 p-5">
          <h3 className="mb-3 text-center font-semibold text-foreground">تأجيل الجلسة</h3>
          <div className="flex flex-wrap justify-center gap-2">
            {[10, 15, 30, 60].map((minutes) => (
              <Button
                key={minutes}
                variant="outline"
                onClick={() => void postponeMinutes(minutes)}
              >
                {toArabicDigits(minutes)} دقيقة
              </Button>
            ))}
          </div>
          <div className="mx-auto mt-3 flex max-w-md gap-2">
            <input
              type="datetime-local"
              value={customPostpone}
              onChange={(event) => setCustomPostpone(event.target.value)}
              className="h-10 flex-1 rounded-lg border border-input bg-background px-3 text-foreground"
            />
            <Button onClick={() => void postponeCustom()} disabled={!customPostpone}>
              اختيار وقت
            </Button>
          </div>
        </div>
      )}

      {!window.wird && (
        <div className="mb-5 rounded-2xl border border-border bg-card p-5 text-center text-muted-foreground">
          قراءة القرآن المحلي متاحة داخل تطبيق سطح المكتب.
        </div>
      )}

      <div className="overflow-hidden rounded-3xl border border-gold/30 bg-card shadow-lg shadow-black/5">
        <div className="border-b border-gold/20 bg-primary px-6 py-3 text-center text-primary-foreground">
          الصفحة {toArabicDigits(page)}
        </div>
        <div className="px-5 py-8 sm:px-10">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <div
              className="quran-text text-right text-foreground"
              style={{ fontSize: `${settings.quranFontSize}px` }}
            >
              {ayahs.map((ayah) => (
                <button
                  key={ayah.globalNumber}
                  type="button"
                  onClick={() => activeSession && setSelectedGlobal(ayah.globalNumber)}
                  className={cn(
                    'inline rounded-lg px-1 text-right leading-loose transition',
                    activeSession && selectedGlobal === ayah.globalNumber
                      ? 'bg-primary/15 text-primary ring-1 ring-primary/40'
                      : 'hover:bg-muted/70',
                  )}
                >
                  {ayah.text}{' '}
                  {settings.showAyahNumbers && <AyahMarker number={ayah.ayahNumber} />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <OrnamentDivider className="my-6" />

      <div className="mb-4 flex justify-center gap-2">
        <Button
          variant="outline"
          onClick={() => setPage((current) => Math.max(1, current - 1))}
          disabled={page === 1}
        >
          <ChevronRight className="h-4 w-4" />
          السابقة
        </Button>
        <Button
          variant="outline"
          onClick={() => setPage((current) => Math.min(604, current + 1))}
          disabled={page === 604}
        >
          التالية
          <ChevronLeft className="h-4 w-4" />
        </Button>
      </div>

      {activeSession && (
        <div className="focus-bottom-actions flex flex-wrap justify-center gap-3">
          <Button
            variant="outline"
            size="lg"
            onClick={() => void onSaveProgress(selectedGlobal)}
          >
            <LogOut className="h-4 w-4" />
            حفظ والخروج
          </Button>
          <Button size="lg" onClick={() => setConfirming(true)}>
            <CheckCircle2 className="h-5 w-5" />
            إنهاء الجلسة
          </Button>
        </div>
      )}

      {confirming && selectedAyah && (
        <div className="dialog-backdrop">
        <div className="session-dialog text-center" role="dialog" aria-modal="true">
          <p className="text-sm text-muted-foreground">وصلت إلى:</p>
          <p className="mt-1 font-semibold text-foreground">
            سورة {selectedAyah.surahName} — الآية {toArabicDigits(selectedAyah.ayahNumber)}
          </p>
          <p className="text-sm text-muted-foreground">
            الصفحة {toArabicDigits(selectedAyah.page)}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="outline" onClick={() => setConfirming(false)}>
              تعديل الموضع
            </Button>
            <Button onClick={() => void complete()}>حفظ وإنهاء</Button>
          </div>
        </div>
        </div>
      )}

      {reachedEnd && (
        <p className="mt-5 rounded-2xl bg-gold/10 p-5 text-center font-semibold text-foreground">
          تقبّل الله، لقد وصلت إلى نهاية القرآن الكريم.
        </p>
      )}
      <LeaveSessionDialog
        open={leaveDialog}
        onReturn={() => setLeaveDialog(false)}
        onSaveAndLeave={() => void onSaveProgress(selectedGlobal)}
        onComplete={() => {
          setLeaveDialog(false)
          setConfirming(true)
        }}
      />
      <SessionExpiredDialog
        open={timeExpired && !continueAfterTime && !expiredAcknowledged && !confirming}
        onContinue={() => {
          setContinueAfterTime(true)
          setExpiredAcknowledged(true)
        }}
        onComplete={() => {
          setExpiredAcknowledged(true)
          setConfirming(true)
        }}
      />
    </div>
  )
}
