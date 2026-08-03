import { ipcMain } from 'electron'
import { SmartInsightsService } from '../services/smart-insights-service'

export function registerInsightsIpc(service: SmartInsightsService): void {
  ipcMain.handle('wird:insights:get-summary', () => service.getSummary())
  ipcMain.handle('wird:insights:get-suggestion', () => service.getSuggestion())
  ipcMain.handle('wird:insights:apply-suggestion', (_event, input: unknown) => service.applySuggestion(input))
  ipcMain.handle('wird:insights:snooze-suggestion', (_event, id: unknown) => service.snoozeSuggestion(id))
  ipcMain.handle('wird:insights:dismiss-suggestion', (_event, id: unknown) => service.dismissSuggestion(id))
}
