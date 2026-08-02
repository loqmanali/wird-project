import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BookOpenCheck, CheckCircle2, Clock3, Layers3, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FocusSessionBar } from '@/components/focus-session-bar'
import { SpiritualCard } from '@/components/spiritual-card'
import { LeaveSessionDialog } from '@/components/leave-session-dialog'
import { SessionExpiredDialog } from '@/components/session-expired-dialog'
import { MushafSpread } from '@/components/mushaf/mushaf-spread'
import { ReadingNavigation } from '@/components/mushaf/reading-navigation'
import { ReadingToolbar } from '@/components/mushaf/reading-toolbar'
import { toArabicDigits } from '@/components/ornaments'
import type {
  QuranAyah,
  MushafPageLayout,
  ReaderState,
  ReminderStatus,
  ReadingPlan,
  ReadingSession,
  SpiritualMessage,
  WirdSettings,
} from '@/lib/wird-types'
import { cn } from '@/lib/utils'
import { getSurah } from '@/lib/quran-data'

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return `${toArabicDigits(String(minutes).padStart(2, '0'))}:${toArabicDigits(
    String(seconds % 60).padStart(2, '0'),
  )}`
}

function sessionDateLabel(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00`)
  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  const localKey = (value: Date) =>
    `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
  if (dateKey === localKey(today)) return 'اليوم'
  if (dateKey === localKey(tomorrow)) return 'غدًا'
  return new Intl.DateTimeFormat('ar-u-nu-latn', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(date)
}

function sessionTimestamp(session: ReadingSession): number {
  if (session.postponedUntil) return new Date(session.postponedUntil).getTime()
  const [year, month, day] = session.scheduledDate.split('-').map(Number)
  const [hour, minute] = session.scheduledTime.split(':').map(Number)
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime()
}

function effectiveSessionDateKey(session: ReadingSession): string {
  const date = new Date(sessionTimestamp(session))
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

function formatSessionClock(session: ReadingSession): string {
  return new Date(sessionTimestamp(session)).toLocaleTimeString('ar-u-nu-latn', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

function formatSessionCountdown(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')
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
  onToggleTheme,
  onUpdateSettings,
}: {
  plan: ReadingPlan
  sessions: ReadingSession[]
  activeSession: ReadingSession | null
  settings: WirdSettings
  reminderStatus: ReminderStatus
  requestedSessionId: number | null
  onStart: (sessionId: number) => Promise<ReadingSession | null>
  onPostpone: (sessionId: number, until: string) => Promise<void>
  onSaveProgress: (globalNumber: number | null, readerState: ReaderState) => Promise<void>
  onComplete: (globalNumber: number) => Promise<unknown>
  onToggleTheme: () => void | Promise<void>
  onUpdateSettings: (change: Partial<WirdSettings>) => void | Promise<void>
}) {
  const [page, setPage] = useState(plan.progress.currentPage)
  const [layouts, setLayouts] = useState<Map<number, MushafPageLayout>>(new Map())
  const layoutCacheRef = useRef<Map<number, MushafPageLayout>>(new Map())
  const [quranPages, setQuranPages] = useState<Map<number, QuranAyah[]>>(new Map())
  const quranCacheRef = useRef<Map<number, QuranAyah[]>>(new Map())
  const [selectedGlobal, setSelectedGlobal] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [remaining, setRemaining] = useState(0)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [activeElapsedSeconds, setActiveElapsedSeconds] = useState(0)
  const [continueAfterTime, setContinueAfterTime] = useState(false)
  const [expiredAcknowledged, setExpiredAcknowledged] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [selectionRequired, setSelectionRequired] = useState(false)
  const [reachedEnd, setReachedEnd] = useState(false)
  const [showPostpone, setShowPostpone] = useState(false)
  const [customPostpone, setCustomPostpone] = useState('')
  const [leaveDialog, setLeaveDialog] = useState(false)
  const [isWide, setIsWide] = useState(() => window.matchMedia('(min-width: 1200px)').matches)
  const [viewportHeight, setViewportHeight] = useState(() => window.innerHeight)
  const [mushafStageTop, setMushafStageTop] = useState(260)
  const [deviceNow, setDeviceNow] = useState(() => Date.now())
  const [startingSession, setStartingSession] = useState(false)
  const [ritualCountdown, setRitualCountdown] = useState<number | null>(null)
  const [ritualMessage, setRitualMessage] = useState<SpiritualMessage | null>(null)
  const [toolsVisible, setToolsVisible] = useState(true)
  const [pageSoundEnabled, setPageSoundEnabled] = useState(
    () => localStorage.getItem('wird:page-sound') === 'true',
  )
  const [completionSummary, setCompletionSummary] = useState<{
    ayahs: number
    pages: number
    minutes: number
    nextPage: number | null
    completed: boolean
    spiritualMessage: SpiritualMessage | null
  } | null>(null)
  const pendingRestoreRef = useRef<ReaderState | null>(null)
  const mushafStageRef = useRef<HTMLDivElement | null>(null)
  const toolsTimerRef = useRef<number | null>(null)

  const availableSession = useMemo(() => {
    const requested = sessions.find(
      (session) =>
        session.id === requestedSessionId &&
        (session.status === 'scheduled' || session.status === 'in_progress' || session.status === 'paused'),
    )
    if (requested) return requested
    const inProgress = sessions.find((session) => session.status === 'in_progress')
    if (inProgress) return inProgress
    const paused = sessions.find((session) => session.status === 'paused')
    if (paused) return paused
    if (reminderStatus.dueSession) return reminderStatus.dueSession
    if (reminderStatus.nextSession) return reminderStatus.nextSession
    const scheduled = sessions.filter((session) => session.status === 'scheduled')
    const now = new Date()
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    return scheduled.find((session) => session.scheduledTime >= currentTime) ?? scheduled.at(-1)
  }, [reminderStatus, requestedSessionId, sessions])

  const step = isWide ? 2 : 1
  const canGoNext = isWide ? page < 603 : page < 604
  const startGlobal = activeSession?.startGlobalAyah ?? null
  const allLoadedAyahs = useMemo(() => [...quranPages.values()].flat(), [quranPages])
  const selectedAyah = allLoadedAyahs.find((ayah) => ayah.globalNumber === selectedGlobal)
  const currentPageAyahs = quranPages.get(page) ?? []
  const currentSurahNumber = currentPageAyahs[0]?.surahNumber ?? null
  const currentSurah = currentSurahNumber ? getSurah(currentSurahNumber) : null
  const currentJuz = currentPageAyahs[0]?.juz ?? null
  const verseGlobals = useMemo(
    () => new Map(allLoadedAyahs.map((ayah) => [`${ayah.surahNumber}:${ayah.ayahNumber}`, ayah.globalNumber])),
    [allLoadedAyahs],
  )
  const selectedVerseKey = selectedAyah ? `${selectedAyah.surahNumber}:${selectedAyah.ayahNumber}` : null
  const reachedSurah =
    activeSession?.endSurah ??
    activeSession?.startSurah ??
    (availableSession?.status === 'in_progress' || availableSession?.status === 'paused'
      ? availableSession.endSurah ?? availableSession.startSurah
      : undefined) ??
    plan.progress.currentSurah
  const reachedAyah =
    activeSession?.endAyah ??
    activeSession?.startAyah ??
    (availableSession?.status === 'in_progress' || availableSession?.status === 'paused'
      ? availableSession.endAyah ?? availableSession.startAyah
      : undefined) ??
    plan.progress.currentAyah
  const startVerseKey =
    reachedSurah && reachedAyah ? `${reachedSurah}:${reachedAyah}` : null

  const loadSpread = useCallback(async (currentPage: number) => {
    if (!window.wird) {
      setLoading(false)
      return
    }
    const wanted = [currentPage]
    if (currentPage < 604) wanted.push(currentPage + 1)
    const missingLayouts = wanted.filter((number) => !layoutCacheRef.current.has(number))
    const missingQuran = wanted.filter((number) => !quranCacheRef.current.has(number))
    setLoading(true)
    try {
      const [loadedLayouts, loadedQuran] = await Promise.all([
        missingLayouts.length
          ? window.wird.mushaf.getPagesLayout(missingLayouts.slice(0, 2))
          : Promise.resolve([]),
        missingQuran.length
          ? window.wird.quran.getPages(missingQuran.slice(0, 2))
          : Promise.resolve([]),
      ])
      for (const layout of loadedLayouts) layoutCacheRef.current.set(layout.pageNumber, layout)
      for (const result of loadedQuran) quranCacheRef.current.set(result.page, result.ayahs)
      for (const cache of [layoutCacheRef.current, quranCacheRef.current]) {
        while (cache.size > 6) {
          const oldest = cache.keys().next().value
          if (typeof oldest === 'number') cache.delete(oldest)
        }
      }
      setLayouts(new Map(layoutCacheRef.current))
      setQuranPages(new Map(quranCacheRef.current))
    } catch (caught) {
      toast.error('تعذر تحميل صفحة المصحف', {
        description: caught instanceof Error ? caught.message : 'حاول الانتقال إلى الصفحة مرة أخرى.',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSpread(page)
  }, [loadSpread, page])

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1200px)')
    const update = () => {
      setIsWide(media.matches)
      setViewportHeight(window.innerHeight)
    }
    media.addEventListener('change', update)
    window.addEventListener('resize', update)
    return () => {
      media.removeEventListener('change', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  useLayoutEffect(() => {
    const measure = () => {
      setViewportHeight(window.innerHeight)
      if (mushafStageRef.current) {
        setMushafStageTop(mushafStageRef.current.getBoundingClientRect().top)
      }
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (mushafStageRef.current?.parentElement) {
      observer.observe(mushafStageRef.current.parentElement)
    }
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [activeSession, showPostpone, selectionRequired])

  useEffect(() => {
    if (!activeSession || !window.wird) {
      setSelectionRequired(false)
      setConfirming(false)
      return
    }
    let cancelled = false
    void window.wird.session.getReaderState(activeSession.id).then((state) => {
      if (cancelled) return
      const restoredPage = state?.page ?? activeSession.endPage ?? activeSession.startPage ?? plan.progress.currentPage
      setPage(restoredPage)
      setSelectedGlobal(
        state?.selectedGlobalAyah ??
          activeSession.endGlobalAyah ??
          activeSession.startGlobalAyah ??
          null,
      )
      pendingRestoreRef.current = state ?? {
        page: restoredPage,
        selectedGlobalAyah: activeSession.startGlobalAyah ?? null,
        scrollPosition: 0,
      }
    })
    return () => {
      cancelled = true
    }
  }, [activeSession, plan.progress.currentPage])

  useEffect(() => {
    const restore = pendingRestoreRef.current
    if (!restore || !layouts.has(restore.page)) return
    window.requestAnimationFrame(() => {
      if (restore.scrollPosition > 0) {
        window.scrollTo({ top: restore.scrollPosition })
      } else if (restore.selectedGlobalAyah) {
        document.getElementById(`ayah-${restore.selectedGlobalAyah}`)?.scrollIntoView({ block: 'center' })
      }
      pendingRestoreRef.current = null
    })
  }, [layouts])

  useEffect(() => {
    if (!activeSession?.startedAt) {
      setRemaining(0)
      setActiveElapsedSeconds(0)
      return
    }
    const update = () => {
      const currentStart = activeSession.activeStartedAt
        ? new Date(activeSession.activeStartedAt).getTime()
        : Date.now()
      const currentSegment = Math.max(0, Math.floor((Date.now() - currentStart) / 1000))
      const activeTotal = Math.max(0, activeSession.activeSeconds + currentSegment)
      const plannedSeconds = activeSession.durationMinutes * 60
      setActiveElapsedSeconds(activeTotal)
      setRemaining(Math.max(0, plannedSeconds - activeTotal))
      setElapsedSeconds(Math.max(0, activeTotal - plannedSeconds))
    }
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [activeSession])

  useEffect(() => {
    if (activeSession) return
    const update = () => setDeviceNow(Date.now())
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [activeSession])

  useEffect(() => {
    if (!activeSession || !window.wird) return
    return window.wird.focus.onLeaveRequested(() => setLeaveDialog(true))
  }, [activeSession])

  useEffect(() => {
    if (!activeSession) {
      setToolsVisible(true)
      return
    }
    toolsTimerRef.current = window.setTimeout(() => setToolsVisible(false), 2200)
    return () => {
      if (toolsTimerRef.current) window.clearTimeout(toolsTimerRef.current)
    }
  }, [activeSession])

  function revealReadingTools(event: React.MouseEvent<HTMLDivElement>) {
    if (!activeSession || event.clientY > 190) return
    setToolsVisible(true)
    if (toolsTimerRef.current) window.clearTimeout(toolsTimerRef.current)
    toolsTimerRef.current = window.setTimeout(() => setToolsVisible(false), 2200)
  }

  const playPageSound = useCallback(() => {
    if (!pageSoundEnabled) return
    const AudioContextClass = window.AudioContext
    const context = new AudioContextClass()
    const duration = .09
    const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let index = 0; index < data.length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / data.length) * .08
    }
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 900
    source.buffer = buffer
    source.connect(filter).connect(context.destination)
    source.start()
    source.addEventListener('ended', () => void context.close())
  }, [pageSoundEnabled])

  const goPrevious = useCallback(() => {
    if (page <= 1) return
    playPageSound()
    setPage((current) => Math.max(1, current - step))
  }, [page, playPageSound, step])
  const goNext = useCallback(
    () => {
      if (!canGoNext) return
      playPageSound()
      setPage((current) => Math.min(604, current + step))
    },
    [canGoNext, playPageSound, step],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return

      const target = event.target
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"], [role="spinbutton"]')
      ) return

      if (event.key === 'ArrowLeft' || event.key === 'PageDown') {
        event.preventDefault()
        goNext()
      }
      if (event.key === 'ArrowRight' || event.key === 'PageUp') {
        event.preventDefault()
        goPrevious()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [goNext, goPrevious])

  const readerState = (): ReaderState => ({
    page,
    selectedGlobalAyah: selectedGlobal,
    scrollPosition: window.scrollY,
  })

  async function start() {
    if (!availableSession || startingSession) return
    setStartingSession(true)
    try {
      if (availableSession.status === 'scheduled') {
        const message = await window.wird?.spiritual?.get('session_start')
        setRitualMessage(message ?? null)
        for (const count of [3, 2, 1]) {
          setRitualCountdown(count)
          await new Promise((resolve) => window.setTimeout(resolve, 520))
        }
        setRitualCountdown(null)
      }
      const session = await onStart(availableSession.id)
      if (session?.startPage) setPage(session.startPage)
      setSelectedGlobal(session?.endGlobalAyah ?? session?.startGlobalAyah ?? null)
      setSelectionRequired(false)
    } finally {
      setRitualCountdown(null)
      setRitualMessage(null)
      setStartingSession(false)
    }
  }

  async function saveAndLeave() {
    await onSaveProgress(selectedGlobal, readerState())
  }

  async function complete() {
    if (!selectedGlobal) {
      setConfirming(false)
      setSelectionRequired(true)
      toast.warning('اختر آخر آية قرأتها أولًا')
      return
    }
    const result = (await onComplete(selectedGlobal)) as {
      reachedEnd?: boolean
      nextAyah?: { page?: number } | null
      session?: {
        startGlobalAyah?: number
        endGlobalAyah?: number
        startPage?: number
        endPage?: number
        startedAt?: string
        completedAt?: string
        activeSeconds?: number
        status?: string
        startSurah?: number
        endSurah?: number
      }
    } | null | undefined
    setReachedEnd(Boolean(result?.reachedEnd))
    if (result?.session) {
      const nextAyah = result.nextAyah as { page?: number; surahNumber?: number } | null | undefined
      const completedSurah =
        result.session.startSurah !== result.session.endSurah ||
        (nextAyah?.surahNumber !== undefined &&
          nextAyah.surahNumber !== result.session.endSurah)
      const occasion = result.reachedEnd
        ? 'quran_completed'
        : completedSurah
          ? 'surah_completed'
          : result.session.status === 'completed'
            ? 'session_completed'
            : 'session_ended_early'
      const spiritualMessage = await window.wird?.spiritual?.get(occasion)
      setCompletionSummary({
        ayahs: Math.max(1, (result.session.endGlobalAyah ?? selectedGlobal) - (result.session.startGlobalAyah ?? selectedGlobal) + 1),
        pages: Math.max(1, (result.session.endPage ?? page) - (result.session.startPage ?? page) + 1),
        minutes: Math.max(0, Math.floor((result.session.activeSeconds ?? 0) / 60)),
        nextPage: result.nextAyah?.page ?? null,
        completed: result.session.status === 'completed',
        spiritualMessage: spiritualMessage ?? null,
      })
    }
    setConfirming(false)
  }

  function requestCompletion() {
    if (!selectedGlobal) {
      setSelectionRequired(true)
      toast.warning('اختر آخر آية قرأتها', {
        description: 'اضغط على أي كلمة في الآية التي وصلت إليها، ثم أنهِ الجلسة.',
      })
      return
    }
    if (!selectedAyah) {
      toast.info('انتظر اكتمال تحميل الصفحة ثم حاول مجددًا')
      return
    }
    setSelectionRequired(false)
    setConfirming(true)
  }

  const plannedSeconds = (activeSession?.durationMinutes ?? 0) * 60
  const timeExpired = Boolean(activeSession && activeElapsedSeconds >= plannedSeconds)
  const completionPercent = plannedSeconds
    ? Math.min(100, Math.round((activeElapsedSeconds / plannedSeconds) * 100))
    : 0
  const availablePageHeight = Math.max(340, viewportHeight - mushafStageTop - 52)
  const spreadMaxWidth = availablePageHeight * (isWide ? 4 / 3 : 2 / 3) + (isWide ? 20 : 0)
  const qcfFontScale = Math.max(.84, Math.min(1.22, 1 + (settings.quranFontSize - 28) * .015))

  return (
    <div
      className={cn('reader-layout mushaf-shell', activeSession && 'focus-mode', toolsVisible && 'tools-visible')}
      onMouseMove={revealReadingTools}
    >
      {ritualCountdown && (
        <div className="reading-ritual" aria-live="assertive">
          <img src="./icon-with-background.svg" alt="" />
          <span>استعن بالله وابدأ</span>
          {ritualMessage && <SpiritualCard compact message={ritualMessage} />}
          <strong>{toArabicDigits(ritualCountdown)}</strong>
        </div>
      )}
      {activeSession && (
        <FocusSessionBar
          sessionNumber={activeSession.sessionOrder ?? 1}
          startTime={formatSessionClock(activeSession)}
          duration={activeSession.durationMinutes}
          page={page}
          timeLabel={timeExpired ? `+ ${formatTime(elapsedSeconds)}` : formatTime(remaining)}
          overtime={timeExpired}
          suspended={!activeSession.activeStartedAt}
          progress={timeExpired ? 1 : Math.max(0, Math.min(1, 1 - remaining / Math.max(1, activeSession.durationMinutes * 60)))}
          early={!timeExpired}
          onLeave={() => setLeaveDialog(true)}
          onPause={() => void saveAndLeave()}
          onComplete={requestCompletion}
        />
      )}

      {!activeSession && (
        <section className="session-status-strip" aria-live="polite">
          <div className="session-status-icon"><BookOpenCheck aria-hidden="true" /></div>
          <div className="session-status-copy">
            {availableSession?.status === 'in_progress' || availableSession?.status === 'paused' ? (
              <><h2>{availableSession.status === 'paused' ? 'جلسة متوقفة مؤقتًا' : 'جلسة غير مكتملة'}</h2><p>قراءتك محفوظة عند الصفحة {toArabicDigits(availableSession.endPage ?? availableSession.startPage ?? page)}</p></>
            ) : availableSession && reminderStatus.dueSession?.id === availableSession.id ? (
              <>
                <h2>حان وقت وردك</h2>
                <p>الساعة {formatSessionClock(availableSession)} · {toArabicDigits(availableSession.durationMinutes)} دقيقة</p>
                <span className="session-countdown-label">بدأ الموعد منذ</span>
                <strong className="next-session-countdown is-overdue" dir="ltr">
                  {formatSessionCountdown(deviceNow - sessionTimestamp(availableSession))}
                </strong>
              </>
            ) : availableSession ? (
              <>
                <h2>الجلسة القادمة</h2>
                <p>{sessionDateLabel(effectiveSessionDateKey(availableSession))}، الساعة {formatSessionClock(availableSession)} · {toArabicDigits(availableSession.durationMinutes)} دقيقة</p>
                <span className="session-countdown-label">متبقي على الموعد</span>
                <strong className="next-session-countdown" dir="ltr">{formatSessionCountdown(sessionTimestamp(availableSession) - deviceNow)}</strong>
              </>
            ) : (
              <><h2>ورد اليوم</h2><p>لا توجد جلسات أخرى مقررة اليوم</p></>
            )}
          </div>
          {availableSession && (
            <div className="session-status-actions">
              <Button disabled={startingSession} onClick={() => void start()}>
                {startingSession
                  ? 'جارٍ فتح الجلسة…'
                  : availableSession.status === 'in_progress' || availableSession.status === 'paused'
                  ? 'استكمال'
                  : reminderStatus.dueSession?.id === availableSession.id
                    ? 'ابدأ الآن'
                    : 'ابدأ مبكرًا'}
              </Button>
              {availableSession.status === 'scheduled' && (
                <Button variant="outline" onClick={() => setShowPostpone(true)}>تأجيل</Button>
              )}
            </div>
          )}
        </section>
      )}

      {showPostpone && availableSession && (
        <div className="postpone-panel mb-5 rounded-2xl border border-gold/30 bg-gold/10 p-5 text-center">
          <h3 className="mb-3 font-semibold">تأجيل الجلسة</h3>
          <div className="flex flex-wrap justify-center gap-2">
            {[10, 15, 30, 60].map((minutes) => <Button key={minutes} variant="outline" onClick={() => void onPostpone(availableSession.id, new Date(Date.now() + minutes * 60_000).toISOString()).then(() => setShowPostpone(false)).catch(() => undefined)}>{toArabicDigits(minutes)} دقيقة</Button>)}
          </div>
          <div className="mx-auto mt-3 flex max-w-md gap-2"><input type="datetime-local" value={customPostpone} onChange={(event) => setCustomPostpone(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3" /><Button disabled={!customPostpone} onClick={() => void onPostpone(availableSession.id, new Date(customPostpone).toISOString()).then(() => setShowPostpone(false)).catch(() => undefined)}>اختيار</Button></div>
        </div>
      )}

      <ReadingToolbar
        page={page}
        theme={settings.theme}
        surahName={currentSurah ? `سورة ${currentSurah.name}` : 'المصحف الشريف'}
        surahNumber={currentSurahNumber}
        surahAyahCount={currentSurah?.ayahCount ?? null}
        currentAyahNumber={selectedAyah?.ayahNumber ?? currentPageAyahs[0]?.ayahNumber ?? null}
        juz={currentJuz}
        lastPositionPage={plan.progress.currentPage}
        lastPositionSurah={plan.progress.currentSurah}
        lastPositionAyah={plan.progress.currentAyah}
        onFontChange={(change) => void onUpdateSettings({ quranFontSize: Math.max(18, Math.min(64, settings.quranFontSize + change)) })}
        onToggleTheme={() => void onToggleTheme()}
        onGoToPage={(next) => Number.isInteger(next) && next >= 1 && next <= 604 && setPage(next)}
        onGoToAyah={async (surahNumber, ayahNumber) => {
          try {
            if (!window.wird) {
              toast.error('خدمة المصحف غير متاحة حاليًا')
              return
            }
            const ayah = await window.wird.quran.getAyah(surahNumber, ayahNumber)
            if (!ayah) {
              toast.error('تعذر العثور على الآية المطلوبة')
              return
            }
            setPage(ayah.page)
            setSelectedGlobal(ayah.globalNumber)
            window.setTimeout(
              () => document.getElementById(`ayah-${ayah.globalNumber}`)?.scrollIntoView({ block: 'center' }),
              160,
            )
          } catch (caught) {
            toast.error('تعذر الانتقال إلى الآية', {
              description: caught instanceof Error ? caught.message : undefined,
            })
          }
        }}
      />
      {selectionRequired && <p role="alert" className="selection-required mb-3 rounded-lg bg-gold/10 px-4 py-2 text-center text-sm font-medium">حدد الآية التي وصلت إليها أولًا.</p>}
      <div ref={mushafStageRef} className="mushaf-stage">
        <MushafSpread
          currentPage={page}
          layouts={layouts}
          loading={loading}
          selectedVerseKey={selectedVerseKey}
          startVerseKey={startVerseKey}
          startGlobal={startGlobal}
          verseGlobals={verseGlobals}
          onSelect={(verseKey) => {
            const [surahNumber, ayahNumber] = verseKey.split(':').map(Number)
            const ayah = allLoadedAyahs.find(
              (candidate) =>
                candidate.surahNumber === surahNumber && candidate.ayahNumber === ayahNumber,
            )
            if (!activeSession || !ayah || (startGlobal !== null && ayah.globalNumber < startGlobal)) return
            setSelectedGlobal(ayah.globalNumber)
            setSelectionRequired(false)
          }}
          maxWidth={spreadMaxWidth}
          fontScale={qcfFontScale}
        />
      </div>
      <ReadingNavigation page={page} canGoNext={canGoNext} onPrevious={goPrevious} onNext={goNext} />

      {confirming && selectedAyah && (
        <div className="dialog-backdrop"><div className="session-dialog text-center" role="dialog" aria-modal="true">
          <p>وصلت إلى:</p><p className="mt-1 font-semibold">سورة {selectedAyah.surahName} — الآية {toArabicDigits(selectedAyah.ayahNumber)}</p><p className="text-sm text-muted-foreground">الصفحة {toArabicDigits(selectedAyah.page)}</p>
          <div className="early-completion-details">
            <p><span>الوقت الفعلي</span><strong dir="ltr">{formatTime(activeElapsedSeconds)}</strong></p>
            <p><span>الوقت المخطط</span><strong>{toArabicDigits(activeSession?.durationMinutes ?? 0)} دقيقة</strong></p>
            <p><span>نسبة الإنجاز</span><strong>{toArabicDigits(completionPercent)}%</strong></p>
          </div>
          {!timeExpired && <p className="early-completion-warning">سيتم تسجيل الوقت الفعلي، ولن تُحسب الجلسة مكتملة.</p>}
          <div className="mt-4 flex justify-center gap-2"><Button variant="outline" onClick={() => setConfirming(false)}>العودة للقراءة</Button><Button onClick={() => void complete()}>{timeExpired ? 'حفظ وإنهاء' : 'تأكيد الإنهاء المبكر'}</Button></div>
        </div></div>
      )}
      {reachedEnd && <p className="mt-5 rounded-2xl bg-gold/10 p-5 text-center font-semibold">تقبّل الله، لقد وصلت إلى نهاية القرآن الكريم.</p>}
      {completionSummary && (
        <div className="dialog-backdrop completion-backdrop">
          <section className="session-dialog completion-dialog" role="dialog" aria-modal="true">
            <span className="completion-mark"><CheckCircle2 /></span>
            <span className="completion-eyebrow"><Sparkles /> تقبّل الله طاعتك</span>
            <h2>{completionSummary.completed ? 'أتممت وردك بنجاح' : 'تم حفظ قراءتك الفعلية'}</h2>
            <p>{completionSummary.completed ? 'جلسة هادئة أخرى أضفتها إلى رحلتك مع القرآن.' : 'انتهت الجلسة مبكرًا، لذلك لم تُحسب ضمن الجلسات المكتملة.'}</p>
            <div className="completion-stats">
              <div><Layers3 /><strong>{toArabicDigits(completionSummary.ayahs)}</strong><small>آيات</small></div>
              <div><BookOpenCheck /><strong>{toArabicDigits(completionSummary.pages)}</strong><small>صفحات</small></div>
              <div><Clock3 /><strong>{toArabicDigits(completionSummary.minutes)}</strong><small>دقائق</small></div>
            </div>
            {completionSummary.nextPage && <p className="completion-next">موعدك القادم يبدأ من الصفحة {toArabicDigits(completionSummary.nextPage)}</p>}
            {completionSummary.spiritualMessage && <SpiritualCard compact message={completionSummary.spiritualMessage} />}
            <Button size="lg" onClick={() => setCompletionSummary(null)}>العودة إلى المصحف</Button>
          </section>
        </div>
      )}
      <LeaveSessionDialog early={!timeExpired} open={leaveDialog} onReturn={() => setLeaveDialog(false)} onSaveAndLeave={() => void saveAndLeave()} onComplete={() => { setLeaveDialog(false); requestCompletion() }} />
      <SessionExpiredDialog open={timeExpired && !continueAfterTime && !expiredAcknowledged && !confirming} onContinue={() => { setContinueAfterTime(true); setExpiredAcknowledged(true) }} onComplete={() => { setExpiredAcknowledged(true); requestCompletion() }} />
    </div>
  )
}
