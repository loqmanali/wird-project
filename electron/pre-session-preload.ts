import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('wird', {
  preSession: {
    getData: () => ipcRenderer.invoke('wird:pre-session:get-data'),
    openSession: () => ipcRenderer.invoke('wird:pre-session:open-session'),
    postpone: (until: string) => ipcRenderer.invoke('wird:pre-session:postpone', until),
    dismiss: () => ipcRenderer.invoke('wird:pre-session:dismiss'),
  },
})
