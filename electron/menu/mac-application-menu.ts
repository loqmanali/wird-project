import { app, Menu } from 'electron'

export function applyMacApplicationMenu(): void {
  if (process.platform !== 'darwin') return
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'وِرد',
        submenu: [
          { role: 'about', label: 'عن وِرد' },
          { type: 'separator' },
          { role: 'hide', label: 'إخفاء وِرد' },
          { role: 'hideOthers', label: 'إخفاء الآخرين' },
          { role: 'unhide', label: 'إظهار الكل' },
          { type: 'separator' },
          { role: 'quit', label: 'إنهاء وِرد' },
        ],
      },
      {
        // Without these roles ⌘C/⌘V/⌘A stop working inside text fields on macOS.
        label: 'تحرير',
        submenu: [
          { role: 'undo', label: 'تراجع' },
          { role: 'redo', label: 'إعادة' },
          { type: 'separator' },
          { role: 'cut', label: 'قص' },
          { role: 'copy', label: 'نسخ' },
          { role: 'paste', label: 'لصق' },
          { role: 'selectAll', label: 'تحديد الكل' },
        ],
      },
      {
        label: 'نافذة',
        submenu: [
          { role: 'minimize', label: 'تصغير' },
          { role: 'zoom', label: 'تكبير' },
          { type: 'separator' },
          { role: 'close', label: 'إغلاق النافذة' },
        ],
      },
    ]),
  )
  app.setAboutPanelOptions({
    applicationName: 'وِرد',
    applicationVersion: app.getVersion(),
    copyright: 'Copyright © 2026 Mohammad Zhour',
  })
}
