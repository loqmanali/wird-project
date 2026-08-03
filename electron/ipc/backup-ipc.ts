import { ipcMain } from 'electron'
import { BackupService } from '../services/backup-service'

export function registerBackupIpc(service: BackupService): void {
  ipcMain.handle('wird:backup:create', () => service.create())
  ipcMain.handle('wird:backup:restore', () => service.restore())
}
