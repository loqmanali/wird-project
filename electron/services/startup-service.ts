import { app } from 'electron'

export class StartupService {
  getEnabled(): boolean {
    return app.getLoginItemSettings().openAtLogin
  }

  setEnabled(enabled: boolean): boolean {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: process.execPath,
      args: app.isPackaged ? [] : [app.getAppPath()],
    })
    return app.getLoginItemSettings().openAtLogin
  }
}
