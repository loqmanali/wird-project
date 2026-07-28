import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('wirdDesktop', {
  isElectron: true,
  getVersion: (): Promise<string> => ipcRenderer.invoke('wird:get-app-version'),
})

contextBridge.exposeInMainWorld('wird', {
  quran: {
    getSurahs: () => ipcRenderer.invoke('wird:quran:get-surahs'),
    getPage: (page: number) => ipcRenderer.invoke('wird:quran:get-page', page),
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
    complete: (sessionId: number, globalNumber: number) =>
      ipcRenderer.invoke('wird:session:complete', sessionId, globalNumber),
    saveProgress: (sessionId: number, globalNumber: number) =>
      ipcRenderer.invoke('wird:session:save-progress', sessionId, globalNumber),
  },
  statistics: {
    get: () => ipcRenderer.invoke('wird:statistics:get'),
  },
  settings: {
    get: () => ipcRenderer.invoke('wird:settings:get'),
    update: (settings: unknown) => ipcRenderer.invoke('wird:settings:update', settings),
  },
})
