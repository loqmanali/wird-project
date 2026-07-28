import { ipcMain } from 'electron'
import { WirdService, type PlanInput, type SettingsInput } from '../services/wird-service'

export function registerWirdIpc(service: WirdService): void {
  ipcMain.handle('wird:quran:get-surahs', () => service.getSurahs())
  ipcMain.handle('wird:quran:get-page', (_event, page: unknown) => service.getPage(page))
  ipcMain.handle('wird:quran:get-ayah', (_event, surah: unknown, ayah: unknown) =>
    service.getAyah(surah, ayah),
  )
  ipcMain.handle('wird:quran:get-next-ayah', (_event, globalNumber: unknown) =>
    service.getNextAyah(globalNumber),
  )

  ipcMain.handle('wird:plan:get', () => service.getPlan())
  ipcMain.handle('wird:plan:save', (_event, plan: PlanInput) => service.savePlan(plan))
  ipcMain.handle('wird:plan:reset', () => service.resetPlan())

  ipcMain.handle('wird:session:get-today', () => service.getTodaySessions())
  ipcMain.handle('wird:session:start', (_event, sessionId: unknown) =>
    service.startSession(sessionId),
  )
  ipcMain.handle(
    'wird:session:complete',
    (_event, sessionId: unknown, globalNumber: unknown) =>
      service.completeSession(sessionId, globalNumber),
  )
  ipcMain.handle(
    'wird:session:save-progress',
    (_event, sessionId: unknown, globalNumber: unknown) =>
      service.saveSessionProgress(sessionId, globalNumber),
  )

  ipcMain.handle('wird:statistics:get', () => service.getStatistics())
  ipcMain.handle('wird:settings:get', () => service.getSettings())
  ipcMain.handle('wird:settings:update', (_event, settings: SettingsInput) =>
    service.updateSettings(settings),
  )
}
