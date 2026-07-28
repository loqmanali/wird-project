import { ipcMain } from 'electron'
import { MushafLayoutDatabase } from '../database/mushaf-layout-database'

export function registerMushafLayoutIpc(database: MushafLayoutDatabase): void {
  ipcMain.handle('wird:mushaf:get-page-layout', (_event, page: unknown) =>
    database.getPageLayout(page),
  )
  ipcMain.handle('wird:mushaf:get-pages-layout', (_event, pages: unknown) =>
    database.getPagesLayout(pages),
  )
}
