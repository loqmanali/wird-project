import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type {
  PlanInput,
  ReminderStatus,
  ReadingPlan,
  ReadingSession,
  Statistics,
  ReaderState,
  ApplySuggestionInput,
  SmartSuggestion,
  SmartSummary,
  SessionPlanInput,
  SessionPlanSnapshot,
  WirdSettings,
} from '@/lib/wird-types'
import { audioManager } from '@/lib/audio-manager'

const defaultSettings: WirdSettings = {
  theme: 'light',
  quranFontSize: 28,
  mushafZoom: 100,
  readerPageMode: 'auto',
  readerFitMode: 'height',
  showAyahNumbers: true,
  lastOpenedPage: 1,
  startupEnabled: false,
  notificationsEnabled: true,
  preSessionWidgetEnabled: true,
  spiritualAudioEnabled: true,
  spiritualMessagesEnabled: true,
  smartSuggestionsEnabled: true,
  selectedTafsirId: 'saadi',
  spiritualContentMode: 'all',
  closeBehavior: 'tray',
}

function actionError(caught: unknown, fallback: string): string {
  const message = caught instanceof Error ? caught.message : fallback
  const translations: Record<string, string> = {
    'Another session is already in progress': 'توجد جلسة أخرى قيد القراءة. أكملها أو احفظ واخرج منها أولًا.',
    'Session cannot be started': 'هذه الجلسة لم تعد متاحة للبدء.',
    'Invalid session progress': 'تعذر حفظ موضع القراءة لهذه الجلسة.',
    'End position cannot precede the session start': 'آخر آية يجب ألا تسبق آية بداية الجلسة.',
    'Only scheduled sessions can be postponed': 'يمكن تأجيل الجلسات التي لم تبدأ فقط.',
    'Postponement time must be in the future': 'اختر وقت تأجيل في المستقبل.',
    'Session schedule conflict': 'يتعارض هذا الموعد مع جلسة أخرى في الخطة. اختر وقتًا مختلفًا.',
    'Session plan limit exceeded': 'يمكنك إنشاء حتى 5 جلسات في خطة الورد.',
    'At least one session is required': 'يجب أن تحتوي خطة الورد على جلسة واحدة على الأقل.',
    'At least one enabled session is required': 'يجب أن تبقى جلسة واحدة نشطة على الأقل.',
    'Active session plan item cannot be removed': 'لا يمكن حذف موعد جلسة جارية أو متوقفة أثناء القراءة.',
    'Invalid duration': 'مدة الجلسة يجب أن تكون بين 5 و120 دقيقة.',
    'At least one repeat day is required': 'اختر يومًا واحدًا على الأقل لتكرار الجلسة.',
  }
  return translations[message] ?? message
}

export function useWird() {
  const [ready, setReady] = useState(false)
  const [plan, setPlan] = useState<ReadingPlan | null>(null)
  const [sessions, setSessions] = useState<ReadingSession[]>([])
  const [sessionHistory, setSessionHistory] = useState<ReadingSession[]>([])
  const [sessionPlan, setSessionPlan] = useState<SessionPlanSnapshot | null>(null)
  const [statistics, setStatistics] = useState<Statistics | null>(null)
  const [smartSummary, setSmartSummary] = useState<SmartSummary | null>(null)
  const [smartSuggestion, setSmartSuggestion] = useState<SmartSuggestion | null>(null)
  const [settings, setSettings] = useState<WirdSettings>(defaultSettings)
  const [activeSession, setActiveSession] = useState<ReadingSession | null>(null)
  const [reminderStatus, setReminderStatus] = useState<ReminderStatus>({
    dueSession: null,
    nextSession: null,
  })
  const [requestedSessionId, setRequestedSessionId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const activeSessionRef = useRef<ReadingSession | null>(null)

  const applyTheme = useCallback((theme: 'light' | 'dark') => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [])

  const refresh = useCallback(async (preserveActiveSession = false) => {
    if (!window.wird) {
      const theme = localStorage.getItem('wird:theme') === 'dark' ? 'dark' : 'light'
      const nextSettings = { ...defaultSettings, theme } as WirdSettings
      setSettings(nextSettings)
      applyTheme(theme)
      setReady(true)
      return
    }
    try {
      const [nextPlan, nextSettings, nextReminderStatus] = await Promise.all([
        window.wird.plan.get(),
        window.wird.settings.get(),
        window.wird.reminders.getStatus(),
      ])
      setPlan(nextPlan)
      setSettings(nextSettings)
      applyTheme(nextSettings.theme)
      setReminderStatus(nextReminderStatus)
      if (nextPlan) {
        const [nextSessions, nextHistory, nextSessionPlan, nextStatistics, nextSummary, nextSuggestion] = await Promise.all([
          window.wird.session.getToday(),
          window.wird.session.getHistory(),
          window.wird.sessionPlan.get(),
          window.wird.statistics.get(),
          window.wird.insights.getSummary(),
          window.wird.insights.getSuggestion(),
        ])
        setSessions(nextSessions)
        setSessionHistory(nextHistory)
        setSessionPlan(nextSessionPlan)
        setStatistics(nextStatistics)
        setSmartSummary(nextSummary)
        setSmartSuggestion(nextSuggestion)
        if (!preserveActiveSession && !activeSessionRef.current) setActiveSession(null)
      } else {
        setSessions([])
        setSessionHistory([])
        setSessionPlan(null)
        setStatistics(null)
        setSmartSummary(null)
        setSmartSuggestion(null)
        activeSessionRef.current = null
        setActiveSession(null)
      }
      setError(null)
    } catch (caught) {
      const message = actionError(caught, 'تعذّر تحميل بيانات التطبيق')
      setError(message)
      toast.error('تعذّر تحديث بيانات التطبيق', { description: message })
    } finally {
      setReady(true)
    }
  }, [applyTheme])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!window.wird) return
    const openRequested = (sessionId: number) => {
      void window.wird?.session.openScheduled(sessionId).then(async () => {
        setRequestedSessionId(sessionId)
        await refresh(false)
      })
    }
    const removeListener = window.wird.desktop.onOpenSession(openRequested)
    void window.wird.desktop.consumePendingSession().then((sessionId) => {
      if (sessionId) openRequested(sessionId)
    })
    return removeListener
  }, [refresh])

  useEffect(() => {
    if (!window.wird) return
    const updateStatus = () => void refresh(Boolean(activeSessionRef.current))
    const removeStatusListener = window.wird.desktop.onStatusChanged(updateStatus)
    const interval = window.setInterval(updateStatus, 30_000)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') updateStatus()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      removeStatusListener()
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [refresh])

  useEffect(() => {
    if (!window.wird) return
    return window.wird.session.onTimingChanged((session) => {
      setSessions((current) =>
        current.map((item) => (item.id === session.id ? session : item)),
      )
      if (activeSessionRef.current?.id !== session.id) return
      activeSessionRef.current = session
      setActiveSession(session)
    })
  }, [])

  const createPlan = useCallback(
    async (input: PlanInput) => {
      if (!window.wird) {
        setError('حفظ الخطة الدائم متاح داخل تطبيق سطح المكتب')
        return
      }
      const saved = await window.wird.plan.save(input)
      setPlan(saved)
      await refresh()
    },
    [refresh],
  )

  const resetPlan = useCallback(async () => {
    if (!window.wird) return
    await window.wird.plan.reset()
    await refresh()
  }, [refresh])

  const updateSettings = useCallback(
    async (change: Partial<WirdSettings>) => {
      if (!window.wird) {
        const next = { ...settings, ...change }
        setSettings(next)
        localStorage.setItem('wird:theme', next.theme)
        applyTheme(next.theme)
        return
      }
      const next = await window.wird.settings.update(change)
      setSettings(next)
      applyTheme(next.theme)
      if (!next.spiritualAudioEnabled) await audioManager.stop()
      if (change.smartSuggestionsEnabled !== undefined) {
        setSmartSuggestion(
          next.smartSuggestionsEnabled
            ? await window.wird.insights.getSuggestion()
            : null,
        )
      }
    },
    [applyTheme, settings],
  )

  const toggleTheme = useCallback(
    () =>
      updateSettings({
        theme: settings.theme === 'dark' ? 'light' : 'dark',
      }),
    [settings.theme, updateSettings],
  )

  const startSession = useCallback(async (sessionId: number) => {
    if (!window.wird) return null
    try {
      await audioManager.play('session-start', `session-start:${sessionId}`)
      const session = await window.wird.session.start(sessionId)
      activeSessionRef.current = session
      setActiveSession(session)
      setRequestedSessionId(null)
      setError(null)
      try {
        await window.wird.focus.enter()
      } catch {
        // Fullscreen is optional; the active session must remain usable.
      }
      toast.success(session.resumed ? 'تم استكمال الجلسة' : 'بدأت جلسة الورد', {
        id: 'session-started',
      })
      return session
    } catch (caught) {
      const message = actionError(caught, 'تعذر بدء الجلسة')
      setError(message)
      toast.error('لم تبدأ الجلسة', { description: message })
      await refresh(false)
      return null
    }
  }, [refresh])

  const saveSessionProgress = useCallback(
    async (globalNumber: number | null, readerState: ReaderState) => {
      if (!window.wird || !activeSession) return
      try {
        await window.wird.session.saveReaderState(activeSession.id, readerState)
        if (globalNumber !== null) {
          await window.wird.session.saveProgress(activeSession.id, globalNumber)
        }
        await window.wird.session.pause(activeSession.id)
        try {
          await window.wird.focus.exit()
        } catch {
          // Saving does not depend on fullscreen state.
        }
        activeSessionRef.current = null
        setActiveSession(null)
        await refresh(false)
        toast.success('تم إيقاف الجلسة مؤقتًا وحفظ موضع القراءة')
      } catch (caught) {
        const message = actionError(caught, 'تعذر حفظ موضع القراءة')
        setError(message)
        toast.error('لم يتم حفظ الجلسة', { description: message })
      }
    },
    [activeSession, refresh],
  )

  const completeSession = useCallback(
    async (globalNumber: number) => {
      if (!window.wird || !activeSession) return null
      try {
        const isLastDailySession = !sessions.some((session) => {
          if (session.id === activeSession.id || session.scheduledDate !== activeSession.scheduledDate) {
            return false
          }
          if (session.sessionOrder !== undefined && activeSession.sessionOrder !== undefined) {
            return session.sessionOrder > activeSession.sessionOrder
          }
          if (session.scheduledTime !== activeSession.scheduledTime) {
            return session.scheduledTime > activeSession.scheduledTime
          }
          return session.id > activeSession.id
        })
        const result = await window.wird.session.complete(activeSession.id, globalNumber)
        if (result.session.status === 'completed') {
          const sound = isLastDailySession ? 'close-app' : 'session-completed'
          await audioManager.play(sound, `${sound}:${result.session.id}`)
        }
        activeSessionRef.current = null
        setActiveSession(null)
        setRequestedSessionId(null)
        await refresh(false)
        toast.success(
          result.session.status === 'completed'
            ? 'تم إنهاء الجلسة مكتملة وحفظ تقدمك'
            : 'تم إنهاء الجلسة مبكرًا وتسجيل وقت القراءة الفعلي',
        )
        return {
          ...result,
          isLastDailySession:
            result.session.status === 'completed' && isLastDailySession,
        }
      } catch (caught) {
        const message = actionError(caught, 'تعذر إنهاء الجلسة')
        setError(message)
        toast.error('لم يتم إنهاء الجلسة', { description: message })
        return null
      } finally {
        try {
          await window.wird.focus.exit()
        } catch {
          // Completion in storage must not depend on the window state.
        }
      }
    },
    [activeSession, refresh, sessions],
  )

  const postponeSession = useCallback(
    async (sessionId: number, until: string) => {
      if (!window.wird) return
      try {
        await window.wird.reminders.postpone(sessionId, until)
        await refresh(false)
        toast.success('تم تأجيل الجلسة')
      } catch (caught) {
        const message = actionError(caught, 'تعذر تأجيل الجلسة')
        setError(message)
        toast.error('لم يتم تأجيل الجلسة', { description: message })
        throw caught
      }
    },
    [refresh],
  )

  const applySessionPlan = useCallback(async (input: SessionPlanInput) => {
    if (!window.wird) return null
    try {
      const saved = await window.wird.sessionPlan.apply(input)
      setSessionPlan(saved)
      await refresh(false)
      toast.success('تم تحديث خطة الورد وإعادة جدولة الجلسات القادمة.')
      return saved
    } catch (caught) {
      const message = actionError(caught, 'تعذر تحديث خطة الورد')
      setError(message)
      toast.error('لم يتم حفظ التغييرات', { description: message })
      throw caught
    }
  }, [refresh])

  const testNotification = useCallback(async () => {
    await window.wird?.reminders.testNotification()
  }, [])

  const setStartupEnabled = useCallback(
    async (enabled: boolean) => {
      if (!window.wird) return
      const actual = await window.wird.desktop.setStartupEnabled(enabled)
      await updateSettings({ startupEnabled: actual })
    },
    [updateSettings],
  )

  const setCloseBehavior = useCallback(
    async (behavior: 'tray' | 'quit') => {
      if (!window.wird) return
      const actual = await window.wird.desktop.setCloseBehavior(behavior)
      await updateSettings({ closeBehavior: actual })
    },
    [updateSettings],
  )

  const createBackup = useCallback(async () => window.wird?.backup.create(), [])
  const restoreBackup = useCallback(async () => window.wird?.backup.restore(), [])

  const applySmartSuggestion = useCallback(async (input: ApplySuggestionInput) => {
    if (!window.wird) return
    await window.wird.insights.applySuggestion(input)
    await refresh(false)
    toast.success('تم تحديث خطة وردك وإعادة جدولة الجلسات القادمة.')
  }, [refresh])

  const snoozeSmartSuggestion = useCallback(async (id: number) => {
    if (!window.wird) return
    await window.wird.insights.snoozeSuggestion(id)
    setSmartSuggestion(null)
    toast.success('سنذكّرك بهذا الاقتراح لاحقًا.')
  }, [])

  const dismissSmartSuggestion = useCallback(async (id: number) => {
    if (!window.wird) return
    await window.wird.insights.dismissSuggestion(id)
    setSmartSuggestion(null)
  }, [])

  return {
    ready,
    plan,
    sessions,
    sessionHistory,
    sessionPlan,
    statistics,
    smartSummary,
    smartSuggestion,
    settings,
    activeSession,
    reminderStatus,
    requestedSessionId,
    error,
    createPlan,
    resetPlan,
    toggleTheme,
    updateSettings,
    startSession,
    saveSessionProgress,
    completeSession,
    postponeSession,
    applySessionPlan,
    testNotification,
    setStartupEnabled,
    setCloseBehavior,
    createBackup,
    restoreBackup,
    applySmartSuggestion,
    snoozeSmartSuggestion,
    dismissSmartSuggestion,
  }
}
