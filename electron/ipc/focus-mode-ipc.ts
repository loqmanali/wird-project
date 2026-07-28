import { ipcMain } from 'electron'
import { FocusModeService } from '../services/focus-mode-service'

export function registerFocusModeIpc(service: FocusModeService): void {
  ipcMain.handle('wird:focus:enter', () => service.enter())
  ipcMain.handle('wird:focus:exit', () => service.exit())
  ipcMain.handle('wird:focus:get-state', () => service.getState())
}
