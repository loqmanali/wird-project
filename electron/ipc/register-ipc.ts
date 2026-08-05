import { ipcMain } from 'electron'
import { WirdService, type PlanInput, type SessionPlanInput, type SettingsInput } from '../services/wird-service'

export function registerWirdIpc(
  service: WirdService,
  onScheduleChanged?: () => void | Promise<void>,
  onSessionStarted?: (sessionId: number) => void,
  onSettingsUpdated?: (settings: ReturnType<WirdService['getSettings']>) => void,
): void {
  ipcMain.handle('wird:quran:get-surahs', () => service.getSurahs())
  ipcMain.handle('wird:quran:get-page', (_event, page: unknown) => service.getPage(page))
  ipcMain.handle('wird:quran:get-pages', (_event, pages: unknown) => service.getPages(pages))
  ipcMain.handle('wird:quran:get-ayah', (_event, surah: unknown, ayah: unknown) =>
    service.getAyah(surah, ayah),
  )
  ipcMain.handle('wird:quran:get-next-ayah', (_event, globalNumber: unknown) =>
    service.getNextAyah(globalNumber),
  )

  ipcMain.handle('wird:plan:get', () => service.getPlan())
  ipcMain.handle('wird:plan:save', (_event, plan: PlanInput) => {
    const saved = service.savePlan(plan)
    onScheduleChanged?.()
    return saved
  })
  ipcMain.handle('wird:plan:reset', () => {
    const result = service.resetPlan()
    onScheduleChanged?.()
    return result
  })

  ipcMain.handle('wird:session-plan:get', () => service.getSessionPlan())
  ipcMain.handle('wird:session-plan:apply', async (_event, input: SessionPlanInput) =>
    service.applySessionPlan(input, async () => {
      await onScheduleChanged?.()
    }),
  )

  ipcMain.handle('wird:session:get-today', () => service.getTodaySessions())
  ipcMain.handle('wird:session:get-history', (_event, limit: unknown) =>
    service.getSessionHistory(limit),
  )
  ipcMain.handle('wird:session:start', (_event, sessionId: unknown) => {
    const session = service.startSession(sessionId)
    onSessionStarted?.(Number(session.id))
    return session
  })
  ipcMain.handle('wird:session:pause', (_event, sessionId: unknown) => {
    const session = service.pauseSession(sessionId)
    onScheduleChanged?.()
    return session
  })
  ipcMain.handle(
    'wird:session:complete',
    (_event, sessionId: unknown, globalNumber: unknown) =>
      {
        const result = service.completeSession(sessionId, globalNumber)
        onScheduleChanged?.()
        return result
      },
  )
  ipcMain.handle(
    'wird:session:save-progress',
    (_event, sessionId: unknown, globalNumber: unknown) =>
      service.saveSessionProgress(sessionId, globalNumber),
  )
  ipcMain.handle('wird:session:save-reader-state', (_event, sessionId: unknown, state: unknown) =>
    service.saveReaderState(sessionId, state),
  )
  ipcMain.handle('wird:session:get-reader-state', (_event, sessionId: unknown) =>
    service.getReaderState(sessionId),
  )

  ipcMain.handle('wird:statistics:get', () => service.getStatistics())
  ipcMain.handle('wird:spiritual:get', (_event, occasion: unknown) =>
    service.getSpiritualMessage(occasion),
  )
  ipcMain.handle('wird:settings:get', () => service.getSettings())
  ipcMain.handle('wird:settings:update', (_event, settings: SettingsInput) => {
    const updated = service.updateSettings(settings)
    onSettingsUpdated?.(updated)
    return updated
  })
}
