import { useCallback, useEffect, useState } from 'react'
import type {
  PlanInput,
  ReminderStatus,
  ReadingPlan,
  ReadingSession,
  Statistics,
  ReaderState,
  WirdSettings,
} from '@/lib/wird-types'

const defaultSettings: WirdSettings = {
  theme: 'light',
  quranFontSize: 28,
  showAyahNumbers: true,
  lastOpenedPage: 1,
  startupEnabled: false,
  notificationsEnabled: true,
  closeBehavior: 'tray',
}

export function useWird() {
  const [ready, setReady] = useState(false)
  const [plan, setPlan] = useState<ReadingPlan | null>(null)
  const [sessions, setSessions] = useState<ReadingSession[]>([])
  const [statistics, setStatistics] = useState<Statistics | null>(null)
  const [settings, setSettings] = useState<WirdSettings>(defaultSettings)
  const [activeSession, setActiveSession] = useState<ReadingSession | null>(null)
  const [reminderStatus, setReminderStatus] = useState<ReminderStatus>({
    dueSession: null,
    nextSession: null,
  })
  const [requestedSessionId, setRequestedSessionId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const applyTheme = useCallback((theme: 'light' | 'dark') => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [])

  const refresh = useCallback(async (_resumeInProgress = false) => {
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
        const [nextSessions, nextStatistics] = await Promise.all([
          window.wird.session.getToday(),
          window.wird.statistics.get(),
        ])
        setSessions(nextSessions)
        setStatistics(nextStatistics)
        setActiveSession(null)
      } else {
        setSessions([])
        setStatistics(null)
        setActiveSession(null)
      }
      setError(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'تعذّر تحميل بيانات التطبيق')
    } finally {
      setReady(true)
    }
  }, [applyTheme])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!window.wird) return
    return window.wird.desktop.onOpenSession((sessionId) => {
      void window.wird?.session.openScheduled(sessionId).then(async () => {
        setRequestedSessionId(sessionId)
        await refresh(false)
      })
    })
  }, [refresh])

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
    const session = await window.wird.session.start(sessionId)
    await window.wird.focus.enter()
    setActiveSession(session)
    return session
  }, [])

  const saveSessionProgress = useCallback(
    async (globalNumber: number | null, readerState: ReaderState) => {
      if (!window.wird || !activeSession) return
      await window.wird.session.saveReaderState(activeSession.id, readerState)
      if (globalNumber !== null) {
        await window.wird.session.saveProgress(activeSession.id, globalNumber)
      }
      await window.wird.focus.exit()
      setActiveSession(null)
      await refresh(false)
    },
    [activeSession, refresh],
  )

  const completeSession = useCallback(
    async (globalNumber: number) => {
      if (!window.wird || !activeSession) return null
      const result = await window.wird.session.complete(activeSession.id, globalNumber)
      await window.wird.focus.exit()
      setActiveSession(null)
      await refresh()
      return result
    },
    [activeSession, refresh],
  )

  const postponeSession = useCallback(
    async (sessionId: number, until: string) => {
      if (!window.wird) return
      await window.wird.reminders.postpone(sessionId, until)
      await refresh(false)
    },
    [refresh],
  )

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

  return {
    ready,
    plan,
    sessions,
    statistics,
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
    testNotification,
    setStartupEnabled,
    setCloseBehavior,
  }
}
