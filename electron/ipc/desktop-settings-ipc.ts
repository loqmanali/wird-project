import { ipcMain } from 'electron'
import { StartupService } from '../services/startup-service'
import { WirdService } from '../services/wird-service'

export function registerDesktopSettingsIpc(
  wird: WirdService,
  startup: StartupService,
): void {
  ipcMain.handle('wird:desktop:get-startup-enabled', () => startup.getEnabled())
  ipcMain.handle('wird:desktop:set-startup-enabled', (_event, enabled: unknown) => {
    if (typeof enabled !== 'boolean') throw new Error('Invalid startup setting')
    const actual = startup.setEnabled(enabled)
    wird.updateSettings({ startupEnabled: actual })
    return actual
  })
  ipcMain.handle('wird:desktop:get-close-behavior', () => wird.getSettings().closeBehavior)
  ipcMain.handle('wird:desktop:set-close-behavior', (_event, behavior: unknown) => {
    if (behavior !== 'tray' && behavior !== 'quit') throw new Error('Invalid close behavior')
    return wird.updateSettings({ closeBehavior: behavior }).closeBehavior
  })
}
