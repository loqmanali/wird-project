import { Menu, Tray, nativeImage } from 'electron'
import type { WirdService } from './wird-service'

export class TrayService {
  private tray: Tray | null = null

  constructor(
    private readonly iconPath: string,
    private readonly wird: WirdService,
    private readonly showWindow: () => void,
    private readonly hideWindow: () => void,
    private readonly openSession: (sessionId: number) => void,
    private readonly quitApplication: () => void,
  ) {}

  create(): void {
    if (this.tray) return
    const icon = nativeImage.createFromPath(this.iconPath)
    if (process.platform === 'darwin') icon.setTemplateImage(true)
    this.tray = new Tray(icon)
    this.tray.setToolTip('وِرد')
    this.tray.on('double-click', this.showWindow)
    this.refresh()
  }

  refresh(): void {
    if (!this.tray) return
    const status = this.wird.getReminderStatus()
    const next = status.nextSession as
      | { id: number; scheduledTime: string; postponedUntil?: string | null }
      | null
    const displayTime = next?.postponedUntil
      ? new Date(next.postponedUntil).toLocaleTimeString('ar-u-nu-latn', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : next?.scheduledTime
    const menu = Menu.buildFromTemplate([
      { label: 'فتح وِرد', click: this.showWindow },
      { label: `الجلسة القادمة: ${displayTime ?? 'لا توجد'}`, enabled: false },
      {
        label: 'ابدأ الجلسة الآن',
        enabled: Boolean(next),
        click: () => next && this.openSession(next.id),
      },
      { type: 'separator' },
      { label: 'إخفاء البرنامج', click: this.hideWindow },
      { label: 'خروج', click: this.quitApplication },
    ])
    this.tray.setContextMenu(menu)
  }

  destroy(): void {
    this.tray?.destroy()
    this.tray = null
  }
}
