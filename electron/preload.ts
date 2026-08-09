import { contextBridge, ipcRenderer } from 'electron'

const mainReady = ipcRenderer.invoke('wird:app:when-ready')

function invokeWhenReady<T>(channel: string, ...args: unknown[]): Promise<T> {
  return mainReady.then(() => ipcRenderer.invoke(channel, ...args) as Promise<T>)
}

contextBridge.exposeInMainWorld('wirdDesktop', {
  isElectron: true,
  platform: process.platform,
  getVersion: (): Promise<string> => invokeWhenReady('wird:get-app-version'),
})

contextBridge.exposeInMainWorld('wird', {
  tafsir: {
    list: () => invokeWhenReady('wird:tafsir:list'),
    get: (input: unknown) => invokeWhenReady('wird:tafsir:get', input),
    getSelected: () => invokeWhenReady('wird:tafsir:get-selected'),
    setSelected: (tafsirId: string) => invokeWhenReady('wird:tafsir:set-selected', tafsirId),
  },
  insights: {
    getSummary: () => invokeWhenReady('wird:insights:get-summary'),
    getSuggestion: () => invokeWhenReady('wird:insights:get-suggestion'),
    applySuggestion: (input: unknown) => invokeWhenReady('wird:insights:apply-suggestion', input),
    snoozeSuggestion: (id: number) => invokeWhenReady('wird:insights:snooze-suggestion', id),
    dismissSuggestion: (id: number) => invokeWhenReady('wird:insights:dismiss-suggestion', id),
  },
  backup: {
    create: () => invokeWhenReady('wird:backup:create'),
    restore: () => invokeWhenReady('wird:backup:restore'),
  },
  audio: {
    play: (sound: string, eventId: string) => invokeWhenReady('wird:audio:play', sound, eventId),
    stop: () => invokeWhenReady('wird:audio:stop'),
    onCommand: (callback: (command: unknown) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, command: unknown) => callback(command)
      ipcRenderer.on('wird:audio:command', listener)
      return () => ipcRenderer.removeListener('wird:audio:command', listener)
    },
  },
  mushaf: {
    getPageLayout: (page: number) => invokeWhenReady('wird:mushaf:get-page-layout', page),
    getPagesLayout: (pages: number[]) =>
      invokeWhenReady('wird:mushaf:get-pages-layout', pages),
  },
  quran: {
    getSurahs: () => invokeWhenReady('wird:quran:get-surahs'),
    getPage: (page: number) => invokeWhenReady('wird:quran:get-page', page),
    getPages: (pages: number[]) => invokeWhenReady('wird:quran:get-pages', pages),
    getAyah: (surah: number, ayah: number) =>
      invokeWhenReady('wird:quran:get-ayah', surah, ayah),
    getNextAyah: (globalNumber: number) =>
      invokeWhenReady('wird:quran:get-next-ayah', globalNumber),
  },
  plan: {
    get: () => invokeWhenReady('wird:plan:get'),
    save: (plan: unknown) => invokeWhenReady('wird:plan:save', plan),
    reset: () => invokeWhenReady('wird:plan:reset'),
  },
  sessionPlan: {
    get: () => invokeWhenReady('wird:session-plan:get'),
    apply: (input: unknown) => invokeWhenReady('wird:session-plan:apply', input),
  },
  session: {
    getToday: () => invokeWhenReady('wird:session:get-today'),
    getHistory: (limit = 200) => invokeWhenReady('wird:session:get-history', limit),
    start: (sessionId: number) => invokeWhenReady('wird:session:start', sessionId),
    pause: (sessionId: number) => invokeWhenReady('wird:session:pause', sessionId),
    complete: (sessionId: number, globalNumber: number) =>
      invokeWhenReady('wird:session:complete', sessionId, globalNumber),
    saveProgress: (sessionId: number, globalNumber: number) =>
      invokeWhenReady('wird:session:save-progress', sessionId, globalNumber),
    openScheduled: (sessionId: number) =>
      invokeWhenReady('wird:session:open-scheduled', sessionId),
    saveReaderState: (sessionId: number, state: unknown) =>
      invokeWhenReady('wird:session:save-reader-state', sessionId, state),
    getReaderState: (sessionId: number) =>
      invokeWhenReady('wird:session:get-reader-state', sessionId),
    onTimingChanged: (callback: (session: unknown) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, session: unknown) => callback(session)
      ipcRenderer.on('wird:session:timing-changed', listener)
      return () => ipcRenderer.removeListener('wird:session:timing-changed', listener)
    },
  },
  statistics: {
    get: () => invokeWhenReady('wird:statistics:get'),
  },
  spiritual: {
    get: (occasion: string) => invokeWhenReady('wird:spiritual:get', occasion),
  },
  settings: {
    get: () => invokeWhenReady('wird:settings:get'),
    update: (settings: unknown) => invokeWhenReady('wird:settings:update', settings),
  },
  reminders: {
    getStatus: () => invokeWhenReady('wird:reminders:get-status'),
    postpone: (sessionId: number, until: string) =>
      invokeWhenReady('wird:reminders:postpone', sessionId, until),
    testNotification: () => invokeWhenReady('wird:reminders:test-notification'),
  },
  focus: {
    enter: () => invokeWhenReady('wird:focus:enter'),
    exit: () => invokeWhenReady('wird:focus:exit'),
    getState: () => invokeWhenReady('wird:focus:get-state'),
    onLeaveRequested: (callback: () => void) => {
      const listener = () => callback()
      ipcRenderer.on('wird:focus:leave-requested', listener)
      return () => ipcRenderer.removeListener('wird:focus:leave-requested', listener)
    },
  },
  desktop: {
    consumePendingSession: () => invokeWhenReady('wird:desktop:consume-pending-session'),
    getStartupEnabled: () => invokeWhenReady('wird:desktop:get-startup-enabled'),
    setStartupEnabled: (enabled: boolean) =>
      invokeWhenReady('wird:desktop:set-startup-enabled', enabled),
    getCloseBehavior: () => invokeWhenReady('wird:desktop:get-close-behavior'),
    setCloseBehavior: (behavior: 'tray' | 'quit') =>
      invokeWhenReady('wird:desktop:set-close-behavior', behavior),
    onOpenSession: (callback: (sessionId: number) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, sessionId: number) =>
        callback(sessionId)
      ipcRenderer.on('wird:open-session', listener)
      return () => ipcRenderer.removeListener('wird:open-session', listener)
    },
    onStatusChanged: (callback: () => void) => {
      const listener = () => callback()
      ipcRenderer.on('wird:status-changed', listener)
      return () => ipcRenderer.removeListener('wird:status-changed', listener)
    },
  },
})
