import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Bookmark, BookmarkPlus, BookOpenCheck, CheckCircle2, Clock3, Layers3, MapPin, Sparkles, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DialogPortal } from '@/components/dialog-portal'
import { FocusSessionBar } from '@/components/focus-session-bar'
import { SpiritualCard } from '@/components/spiritual-card'
import { LeaveSessionDialog } from '@/components/leave-session-dialog'
import { PostponeSessionDialog } from '@/components/postpone-session-dialog'
import { SessionExpiredDialog } from '@/components/session-expired-dialog'
import { TafsirPanel } from '@/components/tafsir-panel'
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
import {
  bookmarkVerseKey,
  loadReaderBookmarks,
  saveReaderBookmarks,
  type ReaderBookmark,
} from '@/lib/reader-bookmarks'
import { clampReaderZoom, resolveReaderLayout } from '../../electron/shared/reader-layout'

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

const MIN_MUSHAF_ZOOM = 80
const MAX_MUSHAF_ZOOM = 160
const DEFAULT_MUSHAF_ZOOM = 100

function clampMushafZoom(value: number): number {
  return Math.max(MIN_MUSHAF_ZOOM, Math.min(MAX_MUSHAF_ZOOM, value))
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
  const [actionGlobal, setActionGlobal] = useState<number | null>(null)
  const [tafsirOpen, setTafsirOpen] = useState(false)
  const [tafsirAyah, setTafsirAyah] = useState<QuranAyah | null>(null)
  const [tafsirAvailable, setTafsirAvailable] = useState(false)
  const [actionAnchor, setActionAnchor] = useState<{ x: number; y: number; above: boolean } | null>(null)
  const [bookmarks, setBookmarks] = useState<ReaderBookmark[]>(loadReaderBookmarks)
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
  const [sessionStatusExpanded, setSessionStatusExpanded] = useState(false)
  const [customPostpone, setCustomPostpone] = useState('')
  const [leaveDialog, setLeaveDialog] = useState(false)
  const [stageSize, setStageSize] = useState(() => ({
    width: Math.max(320, window.innerWidth - 48),
    height: Math.max(360, window.innerHeight - 176),
  }))
  const [deviceNow, setDeviceNow] = useState(() => Date.now())
  const [startingSession, setStartingSession] = useState(false)
  const [ritualCountdown, setRitualCountdown] = useState<number | null>(null)
  const [ritualMessage, setRitualMessage] = useState<SpiritualMessage | null>(null)
  const [toolsVisible, setToolsVisible] = useState(true)
  const [mushafZoom, setMushafZoom] = useState(() => settings.mushafZoom)
  const [pageSoundEnabled, setPageSoundEnabled] = useState(
    () => localStorage.getItem('wird:page-sound') === 'true',
  )
  const [completionSummary, setCompletionSummary] = useState<{
    ayahs: number
    pages: number
    minutes: number
    nextPage: number | null
    completed: boolean
    isLastDailySession: boolean
    spiritualMessage: SpiritualMessage | null
  } | null>(null)
  const pendingRestoreRef = useRef<ReaderState | null>(null)
  const mushafStageRef = useRef<HTMLDivElement | null>(null)
  const sessionStatusRef = useRef<HTMLElement | null>(null)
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

  const readerLayout = useMemo(
    () => resolveReaderLayout({
      workspaceWidth: stageSize.width,
      workspaceHeight: stageSize.height,
      pageMode: settings.readerPageMode,
      fitMode: settings.readerFitMode,
      zoom: mushafZoom,
    }),
    [mushafZoom, settings.readerFitMode, settings.readerPageMode, stageSize.height, stageSize.width],
  )
  const showTwoPages = readerLayout.pageCount === 2
  const step = showTwoPages ? 2 : 1
  const canGoNext = showTwoPages ? page < 603 : page < 604
  const startGlobal = activeSession?.startGlobalAyah ?? null
  const allLoadedAyahs = useMemo(() => [...quranPages.values()].flat(), [quranPages])
  const selectedAyah = allLoadedAyahs.find((ayah) => ayah.globalNumber === selectedGlobal)
  const actionAyah = allLoadedAyahs.find((ayah) => ayah.globalNumber === actionGlobal)
  const currentPageAyahs = quranPages.get(page) ?? []
  const currentSurahNumber = currentPageAyahs[0]?.surahNumber ?? null
  const currentSurah = currentSurahNumber ? getSurah(currentSurahNumber) : null
  const currentJuz = currentPageAyahs[0]?.juz ?? null
  const verseGlobals = useMemo(
    () => new Map(allLoadedAyahs.map((ayah) => [`${ayah.surahNumber}:${ayah.ayahNumber}`, ayah.globalNumber])),
    [allLoadedAyahs],
  )
  const selectedVerseKey = selectedAyah ? `${selectedAyah.surahNumber}:${selectedAyah.ayahNumber}` : null
  const actionVerseKey = actionAyah ? `${actionAyah.surahNumber}:${actionAyah.ayahNumber}` : null
  const tafsirVerseKey = tafsirAyah ? `${tafsirAyah.surahNumber}:${tafsirAyah.ayahNumber}` : null
  const bookmarkedVerseKeys = useMemo(
    () => new Set(bookmarks.map(bookmarkVerseKey)),
    [bookmarks],
  )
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
    if (!window.wird) return
    let cancelled = false
    void window.wird.tafsir.list().then((definitions) => {
      if (!cancelled) setTafsirAvailable(definitions.some((definition) => definition.availability === 'available'))
    }).catch(() => {
      if (!cancelled) setTafsirAvailable(false)
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    setMushafZoom(settings.mushafZoom)
  }, [settings.mushafZoom])

  useEffect(() => {
    if (mushafZoom === settings.mushafZoom) return
    const timer = window.setTimeout(() => {
      void onUpdateSettings({ mushafZoom })
    }, 180)
    return () => window.clearTimeout(timer)
  }, [mushafZoom, onUpdateSettings, settings.mushafZoom])

  useLayoutEffect(() => {
    const measure = () => {
      const stage = mushafStageRef.current
      if (!stage) return
      const style = window.getComputedStyle(stage)
      const horizontalPadding = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
      const verticalPadding = Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom)
      setStageSize({
        width: Math.max(240, stage.clientWidth - horizontalPadding),
        height: Math.max(320, stage.clientHeight - verticalPadding),
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (mushafStageRef.current) observer.observe(mushafStageRef.current)
    return () => {
      observer.disconnect()
    }
  }, [activeSession])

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
    if (!activeSession && availableSession?.status === 'scheduled') return
    setShowPostpone(false)
    setCustomPostpone('')
  }, [activeSession, availableSession?.id, availableSession?.status])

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
    if (!actionAnchor) return
    const closeAction = () => {
      setActionGlobal(null)
      setActionAnchor(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeAction()
    }
    window.addEventListener('resize', closeAction)
    window.addEventListener('scroll', closeAction, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('resize', closeAction)
      window.removeEventListener('scroll', closeAction, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [actionAnchor])

  useEffect(() => {
    if (!sessionStatusExpanded) return
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !sessionStatusRef.current?.contains(event.target)
      ) {
        setSessionStatusExpanded(false)
      }
    }
    document.addEventListener('pointerdown', closeOnOutsidePress, true)
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress, true)
  }, [sessionStatusExpanded])

  useEffect(() => {
    if (!activeSession) {
      setToolsVisible(true)
      return
    }
    toolsTimerRef.current = window.setTimeout(() => setToolsVisible(false), 3600)
    return () => {
      if (toolsTimerRef.current) window.clearTimeout(toolsTimerRef.current)
    }
  }, [activeSession])

  function revealReadingTools(event: React.MouseEvent<HTMLDivElement>) {
    if (!activeSession || event.clientY > 40) return
    setToolsVisible(true)
    if (toolsTimerRef.current) window.clearTimeout(toolsTimerRef.current)
    toolsTimerRef.current = window.setTimeout(() => setToolsVisible(false), 3600)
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

  const closePostpone = useCallback(() => {
    setShowPostpone(false)
    setCustomPostpone('')
  }, [])

  const goPrevious = useCallback(() => {
    if (page <= 1) return
    playPageSound()
    setActionGlobal(null)
    setActionAnchor(null)
    setPage((current) => Math.max(1, current - step))
  }, [page, playPageSound, step])
  const goNext = useCallback(
    () => {
      if (!canGoNext) return
      playPageSound()
      setActionGlobal(null)
      setActionAnchor(null)
      setPage((current) => Math.min(604, current + step))
    },
    [canGoNext, playPageSound, step],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey) return

      if (event.key === 'Alt' && activeSession) {
        event.preventDefault()
        setToolsVisible((visible) => !visible)
        return
      }

      if (event.ctrlKey) {
        if (event.key === '+' || event.key === '=') {
          event.preventDefault()
          void onUpdateSettings({ readerFitMode: 'custom' })
          setMushafZoom((current) => clampMushafZoom(current + 10))
        } else if (event.key === '-') {
          event.preventDefault()
          void onUpdateSettings({ readerFitMode: 'custom' })
          setMushafZoom((current) => clampMushafZoom(current - 10))
        } else if (event.key === '0') {
          event.preventDefault()
          setMushafZoom(DEFAULT_MUSHAF_ZOOM)
          void onUpdateSettings({ readerFitMode: 'height', mushafZoom: DEFAULT_MUSHAF_ZOOM })
        }
        return
      }

      const target = event.target
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"], [role="spinbutton"]')
      ) return

      if (tafsirOpen) {
        if (event.key === 'Escape') setTafsirOpen(false)
        return
      }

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
  }, [activeSession, goNext, goPrevious, onUpdateSettings, tafsirOpen])

  const readerState = (): ReaderState => ({
    page,
    selectedGlobalAyah: selectedGlobal,
    scrollPosition: window.scrollY,
  })

  function openTafsirForAyah(ayah: QuranAyah) {
    setActionGlobal(null)
    setActionAnchor(null)
    setTafsirAyah(ayah)
    setTafsirOpen(true)
  }

  async function openTafsirFromToolbar() {
    if (!tafsirAvailable) {
      toast.error('ملفات التفاسير غير متوفرة داخل التطبيق.')
      return
    }
    const localAyah = selectedAyah ?? actionAyah
    if (localAyah) {
      openTafsirForAyah(localAyah)
      return
    }
    const fallback = await window.wird?.quran.getAyah(plan.progress.currentSurah, plan.progress.currentAyah)
    if (fallback) {
      openTafsirForAyah(fallback)
      return
    }
    if (currentPageAyahs[0]) openTafsirForAyah(currentPageAyahs[0])
  }

  async function start() {
    if (!availableSession || startingSession) return
    setShowPostpone(false)
    setCustomPostpone('')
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

  function persistBookmarks(next: ReaderBookmark[]) {
    setBookmarks(next)
    saveReaderBookmarks(next)
  }

  function removeBookmark(bookmarkId: string) {
    persistBookmarks(bookmarks.filter((bookmark) => bookmark.id !== bookmarkId))
    toast.success('تم حذف العلامة')
  }

  function toggleActionBookmark() {
    if (!actionAyah) return
    const verseKey = `${actionAyah.surahNumber}:${actionAyah.ayahNumber}`
    const existing = bookmarks.find((bookmark) => bookmarkVerseKey(bookmark) === verseKey)
    if (existing) {
      removeBookmark(existing.id)
      setActionGlobal(null)
      setActionAnchor(null)
      return
    }
    persistBookmarks([
      {
        id: `${Date.now()}-${actionAyah.surahNumber}-${actionAyah.ayahNumber}`,
        page: actionAyah.page,
        surahNumber: actionAyah.surahNumber,
        ayahNumber: actionAyah.ayahNumber,
        surahName: actionAyah.surahName.replace(/^سورة\s+/, ''),
        createdAt: new Date().toISOString(),
      },
      ...bookmarks,
    ])
    toast.success('تمت إضافة العلامة', {
      description: `سورة ${actionAyah.surahName} · الآية ${toArabicDigits(actionAyah.ayahNumber)} · الصفحة ${toArabicDigits(actionAyah.page)}`,
    })
    setActionGlobal(null)
    setActionAnchor(null)
  }

  function completeAtActionAyah() {
    if (!activeSession || !actionAyah) return
    setSelectedGlobal(actionAyah.globalNumber)
    setActionGlobal(null)
    setActionAnchor(null)
    setSelectionRequired(false)
    setConfirming(true)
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
      isLastDailySession?: boolean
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
        isLastDailySession: Boolean(result.isLastDailySession),
        spiritualMessage: spiritualMessage ?? null,
      })
    }
    setConfirming(false)
  }

  function requestCompletion() {
    setActionGlobal(null)
    setActionAnchor(null)
    setConfirming(false)
    setSelectionRequired(true)
  }

  const plannedSeconds = (activeSession?.durationMinutes ?? 0) * 60
  const timeExpired = Boolean(activeSession && activeElapsedSeconds >= plannedSeconds)
  const completionPercent = plannedSeconds
    ? Math.min(100, Math.round((activeElapsedSeconds / plannedSeconds) * 100))
    : 0
  const qcfFontScale = Math.max(.84, Math.min(1.22, 1 + (settings.quranFontSize - 28) * .015))

  return (
    <div
      className={cn('reader-layout reader-workspace mushaf-shell', activeSession && 'focus-mode', toolsVisible && 'tools-visible', tafsirOpen && 'has-tafsir', selectionRequired && 'selection-mode')}
      style={{
        '--reader-mushaf-width': readerLayout.width + 'px',
      } as React.CSSProperties}
      onMouseMove={revealReadingTools}
    >
      {ritualCountdown && (
        <DialogPortal>
          <div className="reading-ritual" aria-live="assertive">
            <img src="./icon-with-background.svg" alt="" />
            <span>استعن بالله وابدأ</span>
            {ritualMessage && <SpiritualCard compact message={ritualMessage} />}
            <strong>{toArabicDigits(ritualCountdown)}</strong>
          </div>
        </DialogPortal>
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
        <section
          ref={sessionStatusRef}
          className={cn('session-status-strip', sessionStatusExpanded && 'is-expanded')}
          aria-live="polite"
          tabIndex={0}
          onClick={(event) => {
            if (!(event.target instanceof HTMLElement) || !event.target.closest('button')) {
              setSessionStatusExpanded((expanded) => !expanded)
            }
          }}
          onKeyDown={(event) => {
            if (event.currentTarget !== event.target) return
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setSessionStatusExpanded((expanded) => !expanded)
            }
            if (event.key === 'Escape') setSessionStatusExpanded(false)
          }}
          aria-label={sessionStatusExpanded ? 'طي تفاصيل الجلسة القادمة' : 'عرض تفاصيل الجلسة القادمة'}
        >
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

      <PostponeSessionDialog
        open={showPostpone && Boolean(availableSession && availableSession.status === 'scheduled')}
        customTime={customPostpone}
        onCustomTimeChange={setCustomPostpone}
        onClose={closePostpone}
        onPostpone={async (until) => {
          if (!availableSession || availableSession.status !== 'scheduled') return
          await onPostpone(availableSession.id, until)
          setShowPostpone(false)
          setCustomPostpone('')
        }}
      />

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
        bookmarks={bookmarks}
        onRemoveBookmark={removeBookmark}
        zoom={mushafZoom}
        onZoomChange={(change) => {
          void onUpdateSettings({ readerFitMode: 'custom' })
          setMushafZoom((current) => clampReaderZoom(current + change))
        }}
        onZoomReset={() => {
          setMushafZoom(DEFAULT_MUSHAF_ZOOM)
          void onUpdateSettings({ readerFitMode: 'height', mushafZoom: DEFAULT_MUSHAF_ZOOM })
        }}
        onToggleTheme={() => void onToggleTheme()}
        onGoToPage={(next) => {
          if (!Number.isInteger(next) || next < 1 || next > 604) return
          setActionGlobal(null)
          setActionAnchor(null)
          setPage(next)
        }}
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
            setActionGlobal(ayah.globalNumber)
            setActionAnchor(null)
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
        tafsirAvailable={tafsirAvailable}
        onOpenTafsir={() => { void openTafsirFromToolbar() }}
      />
      {selectionRequired && activeSession && (
        <section role="alert" className="completion-selection-banner">
          <MapPin aria-hidden="true" />
          <div>
            <strong>حدّد موضع انتهاء الجلسة</strong>
            <span>اضغط الآن على آخر آية وصلت إليها. وضع العلامات متوقف مؤقتًا.</span>
          </div>
          <Button size="icon-sm" variant="ghost" aria-label="إلغاء تحديد موضع الانتهاء" onClick={() => setSelectionRequired(false)}>
            <X />
          </Button>
        </section>
      )}
      {actionAyah && actionAnchor && !selectionRequired && (
        <section
          className={cn('verse-action-card', actionAnchor.above && 'is-above')}
          role="dialog"
          aria-label="إجراءات الآية"
          style={{
            left: actionAnchor.x,
            top: actionAnchor.y,
            transform: actionAnchor.above ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
          }}
        >
          <span className="verse-action-icon"><Bookmark aria-hidden="true" /></span>
          <div className="verse-action-copy">
            <strong>سورة {actionAyah.surahName} · الآية {toArabicDigits(actionAyah.ayahNumber)}</strong>
            <span>الصفحة {toArabicDigits(actionAyah.page)} · الجزء {toArabicDigits(actionAyah.juz)}</span>
          </div>
          <div className="verse-action-actions">
            <Button className="verse-bookmark-button" variant="outline" onClick={toggleActionBookmark}>
              {actionVerseKey && bookmarkedVerseKeys.has(actionVerseKey) ? <Trash2 /> : <BookmarkPlus />}
              {actionVerseKey && bookmarkedVerseKeys.has(actionVerseKey) ? 'حذف العلامة' : 'حفظ علامة'}
            </Button>
            {activeSession && (
              <Button className="verse-complete-button" onClick={completeAtActionAyah}>
                <CheckCircle2 />
                إنهاء هنا
              </Button>
            )}
          </div>
          <Button size="icon-sm" variant="ghost" aria-label="إغلاق إجراءات الآية" onClick={() => { setActionGlobal(null); setActionAnchor(null) }}>
            <X />
          </Button>
        </section>
      )}
      <div
        ref={mushafStageRef}
        className="mushaf-stage"
        style={{
          '--mushaf-stage-max-width': readerLayout.width + 'px',
        } as React.CSSProperties}
      >
        <MushafSpread
          currentPage={page}
          layouts={layouts}
          loading={loading}
          selectedVerseKey={selectedVerseKey}
          actionVerseKey={actionVerseKey}
          tafsirVerseKey={tafsirOpen ? tafsirVerseKey : null}
          bookmarkedVerseKeys={bookmarkedVerseKeys}
          startVerseKey={startVerseKey}
          startGlobal={startGlobal}
          verseGlobals={verseGlobals}
          onSelect={(verseKey, anchor) => {
            const [surahNumber, ayahNumber] = verseKey.split(':').map(Number)
            const ayah = allLoadedAyahs.find(
              (candidate) =>
                candidate.surahNumber === surahNumber && candidate.ayahNumber === ayahNumber,
            )
            if (!ayah || (startGlobal !== null && ayah.globalNumber < startGlobal)) return
            if (tafsirOpen) setTafsirAyah(ayah)
            if (selectionRequired && activeSession) {
              setSelectedGlobal(ayah.globalNumber)
              setSelectionRequired(false)
              setConfirming(true)
              return
            }
            if (actionGlobal === ayah.globalNumber) {
              setActionGlobal(null)
              setActionAnchor(null)
              return
            }
            const verseRects = Array.from(
              document.querySelectorAll<HTMLElement>('.qcf-word[data-verse-key]'),
            )
              .filter((element) => element.dataset.verseKey === verseKey)
              .map((element) => element.getBoundingClientRect())
            const targetRect = verseRects.length
              ? {
                  left: Math.min(...verseRects.map((rect) => rect.left)),
                  right: Math.max(...verseRects.map((rect) => rect.right)),
                  top: Math.min(...verseRects.map((rect) => rect.top)),
                  bottom: Math.max(...verseRects.map((rect) => rect.bottom)),
                }
              : anchor
            const cardHalfWidth = Math.min(144, Math.max(112, (window.innerWidth - 20) / 2))
            const anchorX = (targetRect.left + targetRect.right) / 2
            const x = Math.max(cardHalfWidth + 12, Math.min(window.innerWidth - cardHalfWidth - 12, anchorX))
            const spaceBelow = window.innerHeight - targetRect.bottom
            const spaceAbove = targetRect.top
            const above = spaceBelow < 150 && spaceAbove > spaceBelow
            const gap = 12
            setActionGlobal(ayah.globalNumber)
            setActionAnchor({
              x,
              y: above ? targetRect.top - gap : targetRect.bottom + gap,
              above,
            })
          }}
          onContextSelect={(verseKey) => {
            const [surahNumber, ayahNumber] = verseKey.split(':').map(Number)
            const ayah = allLoadedAyahs.find(
              (candidate) => candidate.surahNumber === surahNumber && candidate.ayahNumber === ayahNumber,
            )
            if (ayah) openTafsirForAyah(ayah)
          }}
          maxWidth={readerLayout.width}
          fontScale={qcfFontScale}
          singlePage={!showTwoPages}
        />
        <ReadingNavigation page={page} canGoNext={canGoNext} onPrevious={goPrevious} onNext={goNext} />
      </div>

      <TafsirPanel
        open={tafsirOpen}
        ayah={tafsirAyah}
        onClose={() => setTafsirOpen(false)}
        onNavigate={(nextAyah) => {
          setTafsirAyah(nextAyah)
          setPage(nextAyah.page)
        }}
      />

      {confirming && selectedAyah && (
        <DialogPortal>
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
        </DialogPortal>
      )}
      {reachedEnd && <p className="mt-5 rounded-2xl bg-gold/10 p-5 text-center font-semibold">تقبّل الله، لقد وصلت إلى نهاية القرآن الكريم.</p>}
      {completionSummary && (
        <DialogPortal>
          <div className="dialog-backdrop completion-backdrop">
            <section
              className={cn(
                'session-dialog completion-dialog',
                completionSummary.isLastDailySession && 'is-day-closing',
              )}
              role="dialog"
              aria-modal="true"
              aria-labelledby="completion-title"
            >
            <span className="completion-mark"><CheckCircle2 /></span>
            <span className="completion-eyebrow"><Sparkles /> {completionSummary.isLastDailySession ? 'ختام وِرد اليوم' : 'تقبّل الله طاعتك'}</span>
            <h2 id="completion-title">{completionSummary.isLastDailySession ? 'تمّ وِردك لهذا اليوم' : completionSummary.completed ? 'أتممت وردك بنجاح' : 'تم حفظ قراءتك الفعلية'}</h2>
            <p>{completionSummary.isLastDailySession ? 'تقبّل الله منك، وبارك لك فيما قرأت.' : completionSummary.completed ? 'جلسة هادئة أخرى أضفتها إلى رحلتك مع القرآن.' : 'انتهت الجلسة مبكرًا، لذلك لم تُحسب ضمن الجلسات المكتملة.'}</p>
            <div className="completion-stats">
              <div><Layers3 /><strong>{toArabicDigits(completionSummary.ayahs)}</strong><small>آيات</small></div>
              <div><BookOpenCheck /><strong>{toArabicDigits(completionSummary.pages)}</strong><small>صفحات</small></div>
              <div><Clock3 /><strong>{toArabicDigits(completionSummary.minutes)}</strong><small>دقائق</small></div>
            </div>
            {completionSummary.isLastDailySession && (
              <blockquote className="daily-closing-verses" aria-label="خاتمة وِرد اليوم من سورة الصافات">
                <span>سُبْحَانَ رَبِّكَ رَبِّ الْعِزَّةِ عَمَّا يَصِفُونَ <b>﴿١٨٠﴾</b></span>
                <span>وَسَلَامٌ عَلَى الْمُرْسَلِينَ <b>﴿١٨١﴾</b></span>
                <span>وَالْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ <b>﴿١٨٢﴾</b></span>
                <footer>سورة الصافات</footer>
              </blockquote>
            )}
            {completionSummary.nextPage && <p className="completion-next">موعدك القادم يبدأ من الصفحة {toArabicDigits(completionSummary.nextPage)}</p>}
            {completionSummary.spiritualMessage && <SpiritualCard compact message={completionSummary.spiritualMessage} />}
              <Button size="lg" onClick={() => setCompletionSummary(null)}>العودة إلى المصحف</Button>
            </section>
          </div>
        </DialogPortal>
      )}
      <LeaveSessionDialog early={!timeExpired} open={leaveDialog} onReturn={() => setLeaveDialog(false)} onSaveAndLeave={() => void saveAndLeave()} onComplete={() => { setLeaveDialog(false); requestCompletion() }} />
      <SessionExpiredDialog open={timeExpired && !continueAfterTime && !expiredAcknowledged && !confirming} onContinue={() => { setContinueAfterTime(true); setExpiredAcknowledged(true) }} onComplete={() => { setExpiredAcknowledged(true); requestCompletion() }} />
    </div>
  )
}
