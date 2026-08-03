import { app, BrowserWindow, screen, type WebContents } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { WirdService } from './wird-service'
import type { SpiritualAudioService } from './spiritual-audio-service'
import { sessionEffectiveDate } from '../shared/session-time'

export type PreSessionWidgetData = {
  sessionId: number
  sessionOrder: number
  scheduledAt: string
  scheduledTime: string
  durationMinutes: number
  theme: 'light' | 'dark'
  reminderIndex: number
  spiritualMessage: ReturnType<WirdService['getSpiritualMessage']>
}

export class PreSessionWidgetService {
  private window: BrowserWindow | null = null
  private sessionId: number | null = null
  private interval: NodeJS.Timeout | null = null
  private lastReminderIndex = -1

  constructor(
    private readonly wird: WirdService,
    private readonly openSessionPreview: (sessionId: number) => void,
    private readonly audio: SpiritualAudioService,
  ) {}

  start(): void {
    void this.checkNow()
    this.interval = setInterval(() => void this.checkNow(), 10_000)
    screen.on('display-metrics-changed', this.reposition)
    screen.on('display-added', this.reposition)
    screen.on('display-removed', this.reposition)
  }

  stop(): void {
    if (this.interval) clearInterval(this.interval)
    this.interval = null
    screen.removeListener('display-metrics-changed', this.reposition)
    screen.removeListener('display-added', this.reposition)
    screen.removeListener('display-removed', this.reposition)
    this.closeWindow()
  }

  async checkNow(sessionId?: number): Promise<void> {
    if (this.window && !this.window.isDestroyed()) return
    const candidate = this.wird.getPreSessionCandidate(sessionId) as
      | Record<string, unknown>
      | null
    if (!candidate) return
    await this.show(Number(candidate.id))
  }

  async show(sessionId: number): Promise<void> {
    if (this.window && !this.window.isDestroyed()) {
      if (this.sessionId === sessionId) return
      this.closeWindow()
    }
    const candidate = this.wird.getPreSessionCandidate(sessionId) as
      | Record<string, unknown>
      | null
    if (!candidate) return

    this.sessionId = sessionId
    this.wird.markPreSessionWidgetShown(sessionId)
    this.window = new BrowserWindow({
      width: 420,
      height: 350,
      frame: false,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      backgroundColor: this.wird.getSettings().theme === 'dark' ? '#202327' : '#fff8ec',
      webPreferences: {
        preload: path.join(__dirname, '../pre-session-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    })
    this.window.setAlwaysOnTop(true, 'floating')
    this.window.on('closed', () => {
      this.window = null
      this.sessionId = null
    })
    this.window.once('ready-to-show', () => {
      this.reposition()
      this.window?.showInactive()
      const capturePath = process.env.WIRD_PHASE6_CAPTURE_PATH
      if (capturePath && path.isAbsolute(capturePath)) {
        setTimeout(() => {
          void this.window?.webContents
            .executeJavaScript('document.fonts.ready')
            .then(() => this.window?.webContents.capturePage())
            .then((image) => {
              if (!image) return
              fs.mkdirSync(path.dirname(capturePath), { recursive: true })
              fs.writeFileSync(capturePath, image.toPNG())
              app.quit()
            })
        }, 600)
      }
    })
    const devServerUrl = process.env.VITE_DEV_SERVER_URL
    if (devServerUrl) {
      await this.window.loadURL(`${devServerUrl}?preSessionWidget=1`)
    } else {
      const rendererPath = app.isPackaged
        ? path.join(app.getAppPath(), 'dist', 'index.html')
        : path.join(__dirname, '../../../dist/index.html')
      await this.window.loadFile(rendererPath, {
        query: { preSessionWidget: '1' },
      })
    }
    if (this.window && !this.window.isDestroyed()) {
      this.audio.play('pre-session', `pre-session:${sessionId}`, this.window.webContents)
    }
  }

  private readonly reposition = (): void => {
    if (!this.window || this.window.isDestroyed()) return
    const mainWindow = BrowserWindow.getAllWindows().find(
      (candidate) => candidate !== this.window && !candidate.isDestroyed(),
    )
    const display = mainWindow
      ? screen.getDisplayNearestPoint(mainWindow.getBounds())
      : screen.getPrimaryDisplay()
    const { x, y, width, height } = display.workArea
    const bounds = this.window.getBounds()
    const margin = 18
    this.window.setPosition(x + width - bounds.width - margin, y + height - bounds.height - margin)
  }

  getData(sender: WebContents): PreSessionWidgetData {
    this.assertSender(sender)
    if (!this.sessionId) throw new Error('No pre-session reminder is active')
    const session = this.wird.getSession(this.sessionId) as Record<string, unknown>
    const effectiveDate = sessionEffectiveDate({
      scheduledDate: String(session.scheduledDate),
      scheduledTime: String(session.scheduledTime),
      postponedUntil: session.postponedUntil ? String(session.postponedUntil) : null,
    })
    let reminderIndex = Math.floor(Math.random() * 3)
    if (reminderIndex === this.lastReminderIndex) reminderIndex = (reminderIndex + 1) % 3
    this.lastReminderIndex = reminderIndex
    return {
      sessionId: Number(session.id),
      sessionOrder: Number(session.sessionOrder ?? 1),
      scheduledAt: effectiveDate.toISOString(),
      scheduledTime: `${String(effectiveDate.getHours()).padStart(2, '0')}:${String(
        effectiveDate.getMinutes(),
      ).padStart(2, '0')}`,
      durationMinutes: Number(session.durationMinutes),
      theme: this.wird.getSettings().theme === 'dark' ? 'dark' : 'light',
      reminderIndex,
      spiritualMessage: this.wird.getSpiritualMessage('before_session'),
    }
  }

  openSession(sender: WebContents): void {
    this.assertSender(sender)
    if (!this.sessionId) return
    const sessionId = this.sessionId
    this.audio.stop()
    this.closeWindow()
    this.openSessionPreview(sessionId)
  }

  dismiss(sender: WebContents): void {
    this.assertSender(sender)
    if (this.sessionId) this.wird.dismissPreSessionWidget(this.sessionId)
    this.closeWindow()
  }

  closeForSession(sessionId: number): void {
    if (this.sessionId === sessionId) this.closeWindow()
  }

  closeWindow(): void {
    this.window?.close()
    this.window = null
    this.sessionId = null
  }

  assertSender(sender: WebContents): void {
    if (!this.window || this.window.isDestroyed() || sender.id !== this.window.webContents.id) {
      throw new Error('Pre-session IPC is only available to the widget')
    }
  }
}
