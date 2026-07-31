import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('wirdDesktop', {
  isElectron: true,
  getVersion: (): Promise<string> => ipcRenderer.invoke('wird:get-app-version'),
})

contextBridge.exposeInMainWorld('wird', {
  audio: {
    play: (sound: string, eventId: string) => ipcRenderer.invoke('wird:audio:play', sound, eventId),
    stop: () => ipcRenderer.invoke('wird:audio:stop'),
    onCommand: (callback: (command: unknown) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, command: unknown) => callback(command)
      ipcRenderer.on('wird:audio:command', listener)
      return () => ipcRenderer.removeListener('wird:audio:command', listener)
    },
  },
  mushaf: {
    getPageLayout: (page: number) => ipcRenderer.invoke('wird:mushaf:get-page-layout', page),
    getPagesLayout: (pages: number[]) =>
      ipcRenderer.invoke('wird:mushaf:get-pages-layout', pages),
  },
  quran: {
    getSurahs: () => ipcRenderer.invoke('wird:quran:get-surahs'),
    getPage: (page: number) => ipcRenderer.invoke('wird:quran:get-page', page),
    getPages: (pages: number[]) => ipcRenderer.invoke('wird:quran:get-pages', pages),
    getAyah: (surah: number, ayah: number) =>
      ipcRenderer.invoke('wird:quran:get-ayah', surah, ayah),
    getNextAyah: (globalNumber: number) =>
      ipcRenderer.invoke('wird:quran:get-next-ayah', globalNumber),
  },
  plan: {
    get: () => ipcRenderer.invoke('wird:plan:get'),
    save: (plan: unknown) => ipcRenderer.invoke('wird:plan:save', plan),
    reset: () => ipcRenderer.invoke('wird:plan:reset'),
  },
  session: {
    getToday: () => ipcRenderer.invoke('wird:session:get-today'),
    start: (sessionId: number) => ipcRenderer.invoke('wird:session:start', sessionId),
    pause: (sessionId: number) => ipcRenderer.invoke('wird:session:pause', sessionId),
    complete: (sessionId: number, globalNumber: number) =>
      ipcRenderer.invoke('wird:session:complete', sessionId, globalNumber),
    saveProgress: (sessionId: number, globalNumber: number) =>
      ipcRenderer.invoke('wird:session:save-progress', sessionId, globalNumber),
    openScheduled: (sessionId: number) =>
      ipcRenderer.invoke('wird:session:open-scheduled', sessionId),
    saveReaderState: (sessionId: number, state: unknown) =>
      ipcRenderer.invoke('wird:session:save-reader-state', sessionId, state),
    getReaderState: (sessionId: number) =>
      ipcRenderer.invoke('wird:session:get-reader-state', sessionId),
  },
  statistics: {
    get: () => ipcRenderer.invoke('wird:statistics:get'),
  },
  spiritual: {
    get: (occasion: string) => ipcRenderer.invoke('wird:spiritual:get', occasion),
  },
  settings: {
    get: () => ipcRenderer.invoke('wird:settings:get'),
    update: (settings: unknown) => ipcRenderer.invoke('wird:settings:update', settings),
  },
  reminders: {
    getStatus: () => ipcRenderer.invoke('wird:reminders:get-status'),
    postpone: (sessionId: number, until: string) =>
      ipcRenderer.invoke('wird:reminders:postpone', sessionId, until),
    testNotification: () => ipcRenderer.invoke('wird:reminders:test-notification'),
  },
  focus: {
    enter: () => ipcRenderer.invoke('wird:focus:enter'),
    exit: () => ipcRenderer.invoke('wird:focus:exit'),
    getState: () => ipcRenderer.invoke('wird:focus:get-state'),
    onLeaveRequested: (callback: () => void) => {
      const listener = () => callback()
      ipcRenderer.on('wird:focus:leave-requested', listener)
      return () => ipcRenderer.removeListener('wird:focus:leave-requested', listener)
    },
  },
  desktop: {
    consumePendingSession: () => ipcRenderer.invoke('wird:desktop:consume-pending-session'),
    getStartupEnabled: () => ipcRenderer.invoke('wird:desktop:get-startup-enabled'),
    setStartupEnabled: (enabled: boolean) =>
      ipcRenderer.invoke('wird:desktop:set-startup-enabled', enabled),
    getCloseBehavior: () => ipcRenderer.invoke('wird:desktop:get-close-behavior'),
    setCloseBehavior: (behavior: 'tray' | 'quit') =>
      ipcRenderer.invoke('wird:desktop:set-close-behavior', behavior),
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
