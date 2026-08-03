import { ipcMain } from 'electron'
import type { TafsirService } from '../services/tafsir-service'

export function registerTafsirIpc(service: TafsirService): void {
  ipcMain.handle('wird:tafsir:list', () => service.list())
  ipcMain.handle('wird:tafsir:get', (_event, input: unknown) => service.get(input))
  ipcMain.handle('wird:tafsir:get-selected', () => service.getSelected())
  ipcMain.handle('wird:tafsir:set-selected', (_event, tafsirId: unknown) => service.setSelected(tafsirId))
}
