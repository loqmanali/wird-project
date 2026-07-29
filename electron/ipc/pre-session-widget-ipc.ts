import { ipcMain } from 'electron'
import { ReminderService } from '../services/reminder-service'
import { PreSessionWidgetService } from '../services/pre-session-widget-service'

export function registerPreSessionWidgetIpc(
  widget: PreSessionWidgetService,
  reminders: ReminderService,
): void {
  ipcMain.handle('wird:pre-session:get-data', (event) => widget.getData(event.sender))
  ipcMain.handle('wird:pre-session:open-session', (event) => widget.openSession(event.sender))
  ipcMain.handle('wird:pre-session:dismiss', (event) => widget.dismiss(event.sender))
  ipcMain.handle('wird:pre-session:postpone', async (event, until: unknown) => {
    widget.assertSender(event.sender)
    if (typeof until !== 'string') throw new Error('Invalid postponement time')
    const data = widget.getData(event.sender)
    const result = await reminders.postpone(data.sessionId, until)
    setTimeout(() => widget.closeWindow(), 1200)
    return result
  })
}
