import { contextBridge, ipcRenderer } from 'electron'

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
  preSession: {
    getData: () => ipcRenderer.invoke('wird:pre-session:get-data'),
    openSession: () => ipcRenderer.invoke('wird:pre-session:open-session'),
    postpone: (until: string) => ipcRenderer.invoke('wird:pre-session:postpone', until),
    dismiss: () => ipcRenderer.invoke('wird:pre-session:dismiss'),
  },
})
