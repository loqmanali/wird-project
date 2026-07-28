import { ipcMain } from 'electron'
import { ReminderService } from '../services/reminder-service'
import { WirdService } from '../services/wird-service'

export function registerReminderIpc(
  wird: WirdService,
  reminders: ReminderService,
  openSession: (sessionId: number) => void,
): void {
  ipcMain.handle('wird:reminders:get-status', () => wird.getReminderStatus())
  ipcMain.handle(
    'wird:reminders:postpone',
    (_event, sessionId: unknown, until: unknown) => {
      if (!Number.isSafeInteger(sessionId) || typeof until !== 'string') {
        throw new Error('Invalid postponement request')
      }
      return reminders.postpone(Number(sessionId), until)
    },
  )
  ipcMain.handle('wird:reminders:test-notification', () => reminders.testNotification())
  ipcMain.handle('wird:session:open-scheduled', (_event, sessionId: unknown) => {
    if (!Number.isSafeInteger(sessionId)) throw new Error('Invalid session id')
    const session = wird.openScheduledSession(Number(sessionId))
    openSession(Number(sessionId))
    return session
  })
}
