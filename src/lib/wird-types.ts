export type StartType = 'quran' | 'page' | 'ayah'
export type RepeatMode = 'daily' | 'custom'
export type SessionStatus =
  | 'scheduled'
  | 'in_progress'
  | 'paused'
  | 'completed'
  | 'ended_early'
  | 'skipped'

export type ReadingTime = {
  id?: number
  sessionOrder: number
  name?: string
  startTime: string
  durationMinutes: number
  repeatDays?: number[]
  isEnabled?: boolean
  disabledAtUtc?: string | null
}

export type SessionPlanItem = {
  id: number
  sessionOrder: number
  name: string
  startTime: string
  durationMinutes: number
  repeatDays: number[]
  isEnabled: boolean
  disabledAtUtc: string | null
  nextOccurrence: string | null
}

export type SessionPlanItemInput = Omit<SessionPlanItem, 'id' | 'sessionOrder' | 'disabledAtUtc' | 'nextOccurrence'> & {
  id?: number
}

export type SessionPlanInput = {
  sessions: SessionPlanItemInput[]
  progressGlobalAyah?: number
}

export type SessionPlanSnapshot = {
  planId: number
  progress: ReadingProgress
  sessions: SessionPlanItem[]
}

export type PlanInput = {
  startType: StartType
  startSurah?: number
  startAyah?: number
  startPage?: number
  sessionsPerDay: number
  repeatMode: RepeatMode
  repeatDays: number[]
  times: ReadingTime[]
}

export type ReadingProgress = {
  currentSurah: number
  currentAyah: number
  currentPage: number
  currentGlobalAyah: number
  updatedAt: string
}

export type ReadingPlan = PlanInput & {
  id: number
  startSurah: number
  startAyah: number
  startPage: number
  createdAt: string
  updatedAt: string
  progress: ReadingProgress
}

export type QuranAyah = {
  globalNumber: number
  surahNumber: number
  ayahNumber: number
  text: string
  surahName: string
  page: number
  juz: number
  hizb: number | null
  quarter: number | null
}

export type ReaderState = {
  page: number
  selectedGlobalAyah: number | null
  scrollPosition: number
  updatedAt?: string
}

export type MushafWord = {
  id: number
  verseKey: string
  surahNumber: number
  ayahNumber: number
  wordPosition: number
  charType: string
  codeV2: string
  fallbackText: string
}

export type MushafLine = {
  lineNumber: number
  lineType: 'normal' | 'centered' | 'surah-header' | 'bismillah'
  surahNumber: number | null
  words: MushafWord[]
}

export type MushafPageLayout = {
  pageNumber: number
  lineCount: number
  fontFile: string
  fontName: string
  lines: MushafLine[]
}

export type Surah = {
  number: number
  name: string
  ayahCount: number
  startGlobalAyah: number
  endGlobalAyah: number
}

export type ReadingSession = {
  id: number
  planId: number
  scheduledDate: string
  scheduledTime: string
  sessionOrder?: number
  durationMinutes: number
  postponedUntil?: string | null
  notificationShownAt?: string | null
  startedAt: string | null
  activeStartedAt: string | null
  pausedAt: string | null
  activeSeconds: number
  completedAt: string | null
  startSurah?: number
  startAyah?: number
  startPage?: number
  startGlobalAyah?: number
  endSurah?: number
  endAyah?: number
  endPage?: number
  endGlobalAyah?: number
  status: SessionStatus
  resumed?: boolean
}

export type WirdSettings = {
  theme: 'light' | 'dark'
  quranFontSize: number
  mushafZoom: number
  readerPageMode: 'auto' | 'single' | 'spread'
  readerFitMode: 'height' | 'width' | 'custom'
  showAyahNumbers: boolean
  lastOpenedPage: number
  startupEnabled: boolean
  notificationsEnabled: boolean
  preSessionWidgetEnabled: boolean
  spiritualAudioEnabled: boolean
  spiritualMessagesEnabled: boolean
  smartSuggestionsEnabled: boolean
  selectedTafsirId: TafsirId
  spiritualContentMode: 'all' | 'verse_dua' | 'hadith' | 'encouragement'
  closeBehavior: 'tray' | 'quit'
}

export type TafsirId = 'saadi' | 'muyassar' | 'ibn-kathir' | 'tabari' | 'qurtubi'

export type TafsirDefinition = {
  id: TafsirId
  displayName: string
  shortName: string
  description: string
  order: number
  isDefault: boolean
  language: 'ar'
  sourceName: 'QUL by Tarteel'
  sourceUrl: string
  author: string
  availability: 'available' | 'missing'
}

export type TafsirResult = {
  tafsirId: TafsirId
  tafsirName: string
  requestedAyahKey: string
  sourceAyahKey: string
  coveredAyahKeys: string[]
  isGrouped: boolean
  textHtml: string
  textPlain: string
  sourceName: 'QUL by Tarteel'
}

export type BackupActionResult =
  | { status: 'cancelled' }
  | { status: 'success'; title: string; message: string }
    | { status: 'error'; title: string; message: string }

export type InsightPeriod = 'morning' | 'afternoon' | 'evening' | 'night'

export type SmartSummary = {
  windowDays: 14
  scheduledSessions: number
  completedSessions: number
  completionRate: number
  totalActiveSeconds: number
  medianCompletedSeconds: number
  postponedSessions: number
  endedEarlySessions: number
  bestPeriod: InsightPeriod | null
  enoughDataForSuggestion: boolean
  insufficientDataMessage: string | null
}

export type SmartSuggestionChange =
  | { type: 'change_session_time'; sessionOrder: number; currentTime: string; suggestedTime: string; durationMinutes: number }
  | { type: 'decrease_duration' | 'increase_duration'; sessionOrder: number; startTime: string; currentDuration: number; suggestedDuration: number }
  | { type: 'reduce_daily_sessions'; currentCount: number; suggestedCount: number; keepSessionOrders: number[]; preferredSessionOrder: number }

export type SmartSuggestion = {
  id: number
  type: SmartSuggestionChange['type']
  status: 'pending' | 'snoozed'
  evidence: Record<string, number | string | number[]>
  suggestedChange: SmartSuggestionChange
  generatedAtUtc: string
  snoozedUntilUtc: string | null
  expiresAtUtc: string
}

export type ApplySuggestionInput = {
  suggestionId: number
  startTime?: string
  durationMinutes?: number
  keepSessionOrders?: number[]
}

export type SpiritualOccasion =
  | 'app_open'
  | 'before_session'
  | 'session_start'
  | 'session_completed'
  | 'session_ended_early'
  | 'session_missed'
  | 'weekly_summary'
  | 'surah_completed'
  | 'quran_completed'

export type SpiritualMessage = {
  id: number
  type: 'verse' | 'hadith' | 'dua' | 'dhikr' | 'encouragement'
  text: string
  source: string
  reference: string
  narrator: string | null
  grade: string | null
  reviewUrl: string | null
  occasion: SpiritualOccasion
}

export type Statistics = {
  completedSessions: number
  incompleteSessions: number
  totalMinutes: number
  readingDays: number
  ayahsRead: number
  approximatePages: number
  lastPosition: QuranAyah | null
  weeklyTrend: Array<{
    date: string
    minutes: number
    pages: number
    sessions: number
  }>
}

export type WirdApi = {
  tafsir: {
    list: () => Promise<TafsirDefinition[]>
    get: (input: { tafsirId: TafsirId; ayahKey: string }) => Promise<TafsirResult | null>
    getSelected: () => Promise<TafsirId | null>
    setSelected: (tafsirId: TafsirId) => Promise<TafsirId>
  }
  insights: {
    getSummary: () => Promise<SmartSummary | null>
    getSuggestion: () => Promise<SmartSuggestion | null>
    applySuggestion: (input: ApplySuggestionInput) => Promise<{ success: true }>
    snoozeSuggestion: (id: number) => Promise<{ success: true }>
    dismissSuggestion: (id: number) => Promise<{ success: true }>
  }
  backup: {
    create: () => Promise<BackupActionResult>
    restore: () => Promise<BackupActionResult>
  }
  audio?: {
    play: (sound: SpiritualSound, eventId: string) => Promise<boolean>
    stop: () => Promise<void>
    onCommand: (callback: (command: SpiritualAudioCommand) => void) => () => void
  }
  preSession?: {
    getData: () => Promise<PreSessionWidgetData>
    openSession: () => Promise<void>
    postpone: (until: string) => Promise<ReadingSession>
    dismiss: () => Promise<void>
  }
  mushaf: {
    getPageLayout: (page: number) => Promise<MushafPageLayout>
    getPagesLayout: (pages: number[]) => Promise<MushafPageLayout[]>
  }
  quran: {
    getSurahs: () => Promise<Surah[]>
    getPage: (page: number) => Promise<QuranAyah[]>
    getPages: (pages: number[]) => Promise<Array<{ page: number; ayahs: QuranAyah[] }>>
    getAyah: (surah: number, ayah: number) => Promise<QuranAyah | null>
    getNextAyah: (globalNumber: number) => Promise<QuranAyah | null>
  }
  plan: {
    get: () => Promise<ReadingPlan | null>
    save: (plan: PlanInput) => Promise<ReadingPlan>
    reset: () => Promise<{ success: true }>
  }
  sessionPlan: {
    get: () => Promise<SessionPlanSnapshot | null>
    apply: (input: SessionPlanInput) => Promise<SessionPlanSnapshot>
  }
  session: {
    getToday: () => Promise<ReadingSession[]>
    getHistory: (limit?: number) => Promise<ReadingSession[]>
    start: (sessionId: number) => Promise<ReadingSession>
    pause: (sessionId: number) => Promise<ReadingSession>
    complete: (
      sessionId: number,
      globalNumber: number,
    ) => Promise<{ session: ReadingSession; nextAyah: QuranAyah | null; reachedEnd: boolean }>
    saveProgress: (sessionId: number, globalNumber: number) => Promise<ReadingSession>
    openScheduled: (sessionId: number) => Promise<ReadingSession>
    saveReaderState: (sessionId: number, state: ReaderState) => Promise<ReaderState>
    getReaderState: (sessionId: number) => Promise<ReaderState | null>
    onTimingChanged: (callback: (session: ReadingSession) => void) => () => void
  }
  statistics: {
    get: () => Promise<Statistics | null>
  }
  spiritual: {
    get: (occasion: SpiritualOccasion) => Promise<SpiritualMessage | null>
  }
  settings: {
    get: () => Promise<WirdSettings>
    update: (settings: Partial<WirdSettings>) => Promise<WirdSettings>
  }
  reminders: {
    getStatus: () => Promise<ReminderStatus>
    postpone: (sessionId: number, until: string) => Promise<ReadingSession>
    testNotification: () => Promise<{ success: true }>
  }
  focus: {
    enter: () => Promise<boolean>
    exit: () => Promise<boolean>
    getState: () => Promise<boolean>
    onLeaveRequested: (callback: () => void) => () => void
  }
  desktop: {
    consumePendingSession: () => Promise<number | null>
    getStartupEnabled: () => Promise<boolean>
    setStartupEnabled: (enabled: boolean) => Promise<boolean>
    getCloseBehavior: () => Promise<'tray' | 'quit'>
    setCloseBehavior: (behavior: 'tray' | 'quit') => Promise<'tray' | 'quit'>
    onOpenSession: (callback: (sessionId: number) => void) => () => void
    onStatusChanged: (callback: () => void) => () => void
  }
}

export type SpiritualSound =
  | 'app-open'
  | 'pre-session'
  | 'notification'
  | 'session-start'
  | 'session-completed'
  | 'close-app'

export type SpiritualAudioCommand =
  | { action: 'play'; sound: SpiritualSound; eventId: string }
  | { action: 'stop' }

export type PreSessionWidgetData = {
  sessionId: number
  sessionOrder: number
  scheduledAt: string
  scheduledTime: string
  durationMinutes: number
  theme: 'light' | 'dark'
  reminderIndex: number
  spiritualMessage: SpiritualMessage | null
}

export type ReminderStatus = {
  dueSession: ReadingSession | null
  nextSession: ReadingSession | null
}

export const WEEKDAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
] as const
