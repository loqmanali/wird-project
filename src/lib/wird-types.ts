export type StartType = 'quran' | 'page' | 'ayah'
export type RepeatMode = 'daily' | 'custom'
export type SessionStatus = 'scheduled' | 'in_progress' | 'completed' | 'skipped'

export type ReadingTime = {
  sessionOrder: number
  startTime: string
  durationMinutes: number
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
  durationMinutes: number
  startedAt: string | null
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
}

export type WirdSettings = {
  theme: 'light' | 'dark'
  quranFontSize: number
  showAyahNumbers: boolean
  lastOpenedPage: number
}

export type Statistics = {
  completedSessions: number
  incompleteSessions: number
  totalMinutes: number
  readingDays: number
  ayahsRead: number
  approximatePages: number
  lastPosition: QuranAyah | null
}

export type WirdApi = {
  quran: {
    getSurahs: () => Promise<Surah[]>
    getPage: (page: number) => Promise<QuranAyah[]>
    getAyah: (surah: number, ayah: number) => Promise<QuranAyah | null>
    getNextAyah: (globalNumber: number) => Promise<QuranAyah | null>
  }
  plan: {
    get: () => Promise<ReadingPlan | null>
    save: (plan: PlanInput) => Promise<ReadingPlan>
    reset: () => Promise<{ success: true }>
  }
  session: {
    getToday: () => Promise<ReadingSession[]>
    start: (sessionId: number) => Promise<ReadingSession>
    complete: (
      sessionId: number,
      globalNumber: number,
    ) => Promise<{ session: ReadingSession; nextAyah: QuranAyah | null; reachedEnd: boolean }>
    saveProgress: (sessionId: number, globalNumber: number) => Promise<ReadingSession>
  }
  statistics: {
    get: () => Promise<Statistics | null>
  }
  settings: {
    get: () => Promise<WirdSettings>
    update: (settings: Partial<WirdSettings>) => Promise<WirdSettings>
  }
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
